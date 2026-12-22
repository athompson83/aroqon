import "server-only";
import { BlobNotFoundError, BlobPreconditionFailedError, get, head, list, put } from "@vercel/blob";
import { z } from "zod";
import {
  fileChange,
  fileLocation,
  folderEntry,
  type AccountFile,
  type organizationRequest,
} from "./account-files";
import { draftIndex } from "./compose-backend";
import { readOutreach, readPartnerships } from "./hq";
import { prefix } from "./lead-file-schema";

// Only aliases and explicitly created folders live here. File IDs always
// point to the original private object or mail attachment.
const indexKey = "file-organization/index.json";
const savedIndex = z.strictObject({
  overrides: z
    .array(fileChange)
    .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length),
  folders: z.array(folderEntry).default([]),
});
export class FileConflict extends Error {}

async function readIndex() {
  // The conditional-write token comes from head(), not the HTTP GET ETag.
  // Fetch it first so a simultaneous save can only make our revision stale.
  const current = await head(indexKey).catch((err) => {
    if (err instanceof BlobNotFoundError) return null;
    throw err;
  });
  if (!current) return { overrides: [], folders: [], revision: "new" };
  if (!current.etag) throw new Error("Missing index version");
  const result = await get(indexKey, { access: "private", useCache: false });
  if (!result?.stream) throw new FileConflict();
  const index = savedIndex.parse(await new Response(result.stream).json());
  return { ...index, revision: current.etag };
}

export async function saveFileChanges(input: z.infer<typeof organizationRequest>) {
  const { revision } = input;
  const current = await readIndex();
  // A retry after a lost response can acknowledge a folder that already
  // exists. Every change to stored metadata still requires a matching ETag.
  if (
    "create" in input &&
    current.folders.some((f) => f.account === input.create.account && f.path === input.create.path)
  )
    return current;
  if (revision !== current.revision) throw new FileConflict();
  const labels = new Map(current.overrides.map((row) => [row.id, row]));
  if ("changes" in input) for (const change of input.changes) labels.set(change.id, change);
  const overrides = Array.from(labels.values());
  const folders = "create" in input ? [...current.folders, input.create] : current.folders;
  try {
    const saved = await put(indexKey, JSON.stringify({ overrides, folders }), {
      access: "private",
      addRandomSuffix: false,
      contentType: "application/json",
      ...(revision === "new"
        ? { allowOverwrite: false }
        : { allowOverwrite: true, ifMatch: current.revision }),
    });
    if (!saved.etag) throw new Error("Missing index version");
    return { overrides, folders, revision: saved.etag };
  } catch (err) {
    if (err instanceof BlobPreconditionFailedError) throw new FileConflict();
    // Concurrent first creates may yield an ordinary "already exists" error.
    if (revision === "new" && (await readIndex()).revision !== "new") throw new FileConflict();
    throw err;
  }
}

const partnership = "promotions@theresuscitationist.com";
const folders = { lead: "Leads", inquiry: "Inquiries", draft: "Drafts", upload: "Uploads" };
const blob = z.object({ pathname: z.string(), size: z.int().nonnegative(), uploadedAt: z.date() });

async function listFolder(root: string, warnings: Set<string>) {
  const rows: AccountFile[] = [];
  let cursor: string | undefined;
  try {
    do {
      const page = await list({ prefix: root, cursor, limit: 1000 });
      for (const raw of page.blobs) {
        const item = blob.safeParse(raw);
        const location =
          item.success && item.data.pathname.startsWith(root)
            ? fileLocation(item.data.pathname)
            : null;
        if (!item.success || !location) {
          warnings.add("Some files have unsupported names or paths and could not be listed.");
          continue;
        }
        const { lead, name } = location;
        const source = lead.startsWith("account:")
          ? "upload"
          : lead.startsWith("inquiry:")
            ? "inquiry"
            : lead.startsWith("mail-") && z.uuid().safeParse(lead.slice(5)).success
              ? "draft"
              : "lead";
        rows.push({
          id: item.data.pathname,
          size: item.data.size,
          createdAt: item.data.uploadedAt.toISOString(),
          name,
          source,
          folder: folders[source],
          account:
            source === "upload"
              ? lead.slice(8).toLowerCase()
              : source === "draft"
                ? ""
                : partnership,
          context: {
            upload: "Account upload",
            draft: "Mail attachment",
            inquiry: "Partnership inquiry",
            lead: "Partnership lead",
          }[source],
        });
      }
      if (page.hasMore && (!page.cursor || page.cursor === cursor))
        throw new Error("Missing cursor");
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  } catch {
    warnings.add("Could not list all files in " + root.slice(0, -1) + ".");
  }
  return rows;
}

function contact(row: { company: string; name: string }) {
  return [row.company, row.name].filter(Boolean).join(" · ").replace(/\s+/g, " ").trim();
}

async function inquiryNames(ids: Set<string>) {
  const names = new Map<string, string>();
  // HQ returns a 26th record only to signal another page of 25.
  for (let offset = 0; ids.size && offset <= 100000; offset += 25) {
    const page = await readPartnerships(offset);
    for (const row of page) {
      if (ids.delete(row.id)) names.set(row.id, contact(row));
    }
    if (page.length <= 25) break;
  }
  return names;
}

async function addContext(files: AccountFile[], warnings: Set<string>) {
  const drafts = files.some((f) => f.source === "draft");
  const leads = files.some((f) => f.source === "lead");
  const inquiries = new Set(
    files.filter((f) => f.source === "inquiry").map((f) => f.id.split("/")[1]),
  );
  if (!drafts && !leads && !inquiries.size) return;
  const [{ accounts: senders, drafts: open }, outreach, contacts] = await Promise.all([
    draftIndex().catch(() => {
      warnings.add("Draft details are temporarily unavailable.");
      return { accounts: {} as Record<string, string>, drafts: [] };
    }),
    leads
      ? readOutreach().catch(() => {
          warnings.add("Lead names are temporarily unavailable.");
          return [];
        })
      : [],
    inquiryNames(inquiries).catch(() => {
      warnings.add("Inquiry names are temporarily unavailable.");
      return new Map<string, string>();
    }),
  ]);
  const businesses = new Map(outreach.map((row) => [row.id, contact(row)]));
  const subjects = new Map(open.map((draft) => [draft.id, draft.subject.trim().slice(0, 160)]));
  const linked = new Map<string, string>();
  for (const draft of open) {
    if (!draft.from) continue;
    const account = draft.from.toLowerCase();
    const path = prefix(draft.lead || "mail-" + draft.id);
    for (const name of draft.attachments) {
      const id = path + name;
      // A shared attachment with multiple senders belongs in owner review.
      linked.set(id, linked.has(id) && linked.get(id) !== account ? "" : account);
    }
  }
  for (const file of files) {
    if (file.source === "upload") continue;
    const key = file.id.split("/")[1];
    if (file.source === "draft") {
      const id = key.slice(5);
      file.account = senders[id]?.toLowerCase() ?? "";
      file.context = subjects.get(id) || file.context;
    } else {
      file.context = (file.source === "lead" ? businesses : contacts).get(key) || file.context;
    }
    file.account = linked.get(file.id) ?? file.account;
  }
}

export async function listAccountFiles() {
  const warnings = new Set<string>();
  const [index, pages] = await Promise.all([
    readIndex(),
    Promise.all(["leads/", "inquiries/", "accounts/"].map((root) => listFolder(root, warnings))),
  ]);
  const files = [...new Map(pages.flat().map((file) => [file.id, file])).values()];
  await addContext(files, warnings);
  files.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  return { ...index, files, warnings: [...warnings] };
}
