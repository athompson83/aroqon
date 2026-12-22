import "server-only";
import { get, put, list, head, BlobNotFoundError, BlobPreconditionFailedError } from "@vercel/blob";
import { Resend } from "resend";
import { z } from "zod";
import { env } from "./env";
import { fileType, prefix } from "./lead-file-schema";
import {
  mailDraft,
  maxAttachmentBytes,
  parseRecipients,
  type MailDraft,
  type composeRequest,
} from "./compose-schema";

const root = "mail-drafts/";
const key = (id: string) => root + id + ".json";
const readOptions = { access: "private", useCache: false } as const;
const state = z.discriminatedUnion("status", [
  z.object({ status: z.literal("open"), draft: mailDraft }),
  z.object({ status: z.literal("sending"), draft: mailDraft }),
  z.object({ status: z.literal("sent") }),
  z.object({ status: z.literal("discarded") }),
]);
type Stored = z.infer<typeof state>;

export class ComposeError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

function conflict(): never {
  throw new ComposeError(
    "This draft has changed or is no longer available. Refresh drafts before continuing.",
    409,
  );
}
export function senderList(): string[] {
  const configured = (process.env.HQ_MAIL_SENDERS ?? "")
    .split(/[,;]/)
    .map((v) => v.trim().toLowerCase())
    .filter((v) => z.email().safeParse(v).success);
  return [
    ...new Set(["promotions@theresuscitationist.com", "support@genisys.aroqon.com", ...configured]),
  ];
}

async function read(id: string, forUpdate = false) {
  // The HTTP representation's quoted/weak ETag is not the Blob API's
  // conditional-write token. Read the token BEFORE reading any mutable data.
  const version = forUpdate
    ? await head(key(id)).catch((err) => {
        if (err instanceof BlobNotFoundError) conflict();
        throw err;
      })
    : null;
  if (forUpdate && !version?.etag) conflict();
  const result = await get(key(id), readOptions).catch((err) => {
    if (err instanceof BlobNotFoundError) return null;
    throw err;
  });
  if (!result) return null;
  if (!result.stream) conflict();
  const saved = state.parse(await new Response(result.stream).json());
  if ("draft" in saved && saved.draft.id !== id) conflict();
  return { saved, etag: version?.etag };
}

// A conditional replacement also reserves the draft across parallel functions.
// Terminal markers retain no mail content and prevent replay of old requests.
async function write(id: string, saved: Stored, etag?: string) {
  try {
    return await put(key(id), JSON.stringify(saved), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      ...(etag ? { ifMatch: etag, allowOverwrite: true } : { allowOverwrite: false }),
    });
  } catch (err) {
    if (err instanceof BlobPreconditionFailedError) conflict();
    if (!etag && (await read(id))) conflict();
    throw err;
  }
}
export async function draftsList() {
  const drafts: MailDraft[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: root, cursor, limit: 100 });
    const ids = page.blobs
      .filter((b) => b.size > 32 && b.pathname.endsWith(".json"))
      .map((b) => b.pathname.slice(root.length, -5))
      .filter((id) => z.uuid().safeParse(id).success);
    for (let i = 0; i < ids.length; i += 8) {
      const rows = await Promise.all(ids.slice(i, i + 8).map((id) => read(id)));
      for (const row of rows) if (row?.saved.status === "open") drafts.push(row.saved.draft);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function filesFor(draft: MailDraft, download: boolean) {
  const folder = prefix(draft.lead || "mail-" + draft.id);
  const files: { filename: string; contentType: string; content: Buffer }[] = [];
  let total = 0;
  for (const name of draft.attachments) {
    const path = folder + name;
    const info = await head(path).catch((err) => {
      if (err instanceof BlobNotFoundError)
        throw new ComposeError("An attachment is missing. Remove it or upload it again.");
      throw err;
    });
    if (!Number.isSafeInteger(info.size) || info.size < 1)
      throw new ComposeError("An attachment is empty.");
    total += info.size;
    if (total > maxAttachmentBytes)
      throw new ComposeError("Attachments must total 24 MB or less.", 413);
    if (!download) continue;
    const result = await get(path, readOptions);
    // Compare storage versions on both sides of the uncached download.
    if (!result?.stream || !info.etag)
      throw new ComposeError("An attachment changed. Check the files before sending.", 409);
    const content = Buffer.from(await new Response(result.stream).arrayBuffer());
    if (content.length !== info.size)
      throw new ComposeError("Could not read a complete attachment.", 503);
    const after = await head(path);
    if (after.etag !== info.etag || after.size !== info.size)
      throw new ComposeError("An attachment changed. Check the files before sending.", 409);
    files.push({ filename: name, contentType: fileType(name), content });
  }
  return files;
}

export async function editDraft({ action, draft }: z.infer<typeof composeRequest>) {
  const { id, updatedAt } = draft;
  const current = await read(id, !!updatedAt);
  if (current?.saved.status === "sending")
    throw new ComposeError("Send already started. Check Sent before retrying.", 409);
  if (
    current
      ? current.saved.status !== "open" || current.saved.draft.updatedAt !== updatedAt
      : !!updatedAt
  )
    conflict();

  if (action === "discard") {
    await write(id, { status: "discarded" }, current?.etag);
    return { discarded: true };
  }
  if ((draft.from || action !== "save") && !senderList().includes(draft.from))
    throw new ComposeError("Choose an authorized sender.");
  const next = {
    ...draft,
    updatedAt: new Date(
      Math.max(Date.now(), updatedAt ? Date.parse(updatedAt) + 1 : 0),
    ).toISOString(),
  };
  if (action === "save") {
    await filesFor(draft, false);
    await write(id, { status: "open", draft: next }, current?.etag);
    return { draft: next };
  }
  const to = parseRecipients(draft.to);
  if (!to.success)
    throw new ComposeError("Enter valid email addresses separated by commas or semicolons.");
  if (!draft.subject.trim() || !draft.body.trim())
    throw new ComposeError("Add a subject and message before sending.");
  const attachments = await filesFor(draft, true);
  if (action === "review") return { verified: true };
  if (action !== "send") throw new ComposeError("Unknown mail action.");
  const client = new Resend(env().RESEND_API_KEY);
  const reservation = await write(id, { status: "sending", draft: next }, current?.etag);
  // A timeout may mean Resend accepted the email. Never unlock an uncertain send.
  const unknown = new ComposeError(
    "Send status is uncertain. Check Sent before composing another copy.",
    502,
  );
  const result = await client.emails
    .send(
      {
        from: draft.from,
        to: to.data,
        subject: draft.subject.trim(),
        text: draft.body,
        ...(attachments.length ? { attachments } : {}),
      },
      { idempotencyKey: "hq-compose-" + id },
    )
    .catch(() => {
      throw unknown;
    });
  if (result.error) {
    const code = result.error.statusCode;
    if (!code || code >= 500 || code === 409 || code === 408) throw unknown;
    await write(id, { status: "open", draft }, reservation.etag);
    throw new ComposeError(
      "Resend declined this message. Check the sender, recipients and attachments.",
      422,
    );
  }
  if (!result.data?.id) throw unknown;
  // An accepted email stays locked even when final housekeeping fails.
  await write(id, { status: "sent" }, reservation.etag).catch(() => undefined);
  return { sent: true };
}
