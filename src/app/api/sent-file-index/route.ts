import "server-only";
import { get, put, head, BlobNotFoundError, BlobPreconditionFailedError } from "@vercel/blob";
import { z } from "zod";
import { isOwner } from "@/lib/auth";
import { accountFile, mailCatalog, mailLocation } from "@/lib/account-files";
import { GET as readPage } from "../file-mail/route";

export const dynamic = "force-dynamic";
const key = "file-organization/sent.json";
const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};
const fail = (status: number) => new Response(null, { headers, status });
const sentFile = accountFile.refine(
  (f) => f.source === "sent" && mailLocation(f.id)?.direction === "sent",
);
const state = z.object({
  files: z.array(sentFile),
  first: z.uuid().nullable(),
  previous: z.uuid().nullable(),
  after: z.uuid().nullable(),
  checked: z.number().nonnegative(),
});
const page = mailCatalog
  .extend({
    files: z.array(sentFile),
    scanned: z.array(z.uuid()).max(100),
    first: z.uuid().nullable(),
  })
  .refine(
    (p) =>
      p.first === (p.scanned[0] ?? null) &&
      (!p.next || p.next === p.scanned.at(-1)) &&
      p.files.every((file) => p.scanned.includes(mailLocation(file.id)?.message ?? "")),
  );
const view = (value: z.infer<typeof state>) =>
  Response.json({ files: value.files, more: !!value.after, checked: value.checked }, { headers });
async function current() {
  const meta = await head(key).catch((e) => {
    if (e instanceof BlobNotFoundError) return null;
    throw e;
  });
  if (!meta)
    return {
      value: state.parse({ files: [], first: null, previous: null, after: null, checked: 0 }),
      version: null,
    };
  const data = await get(key, { access: "private", useCache: false });
  if (!data?.stream || !meta.etag) throw new Error();
  return { value: state.parse(await new Response(data.stream).json()), version: meta.etag };
}

// A client can pause and resume the scan. Store IDs and metadata only. Never
// persist provider URLs or re-download the contents of previously indexed mail.
async function index(req: Request) {
  try {
    if (!(await isOwner())) return fail(401);
    const url = new URL(req.url);
    const origin = req.headers.get("origin");
    if (
      req.headers.get("sec-fetch-site") === "cross-site" ||
      ((req.method === "POST" || origin !== null) && origin !== url.origin)
    )
      return fail(403);
    const { value, version } = await current();
    if (req.method === "GET") return view(value);
    if (req.method !== "POST") return fail(405);
    if (!value.after && Date.now() - value.checked < 60000) return view(value);
    const data = new URL("/api/file-mail", url);
    data.searchParams.set("direction", "sent");
    if (value.after) data.searchParams.set("after", value.after);
    const response = await readPage(new Request(data, { signal: req.signal }));
    if (!response.ok) return fail(response.status);
    const parsed = page.safeParse(await response.json());
    if (!parsed.success || (value.after && parsed.data.scanned.includes(value.after)))
      return fail(502);
    const part = parsed.data;
    const previous = value.after ? value.previous : value.first;
    const first = value.after ? value.first : part.first;
    const done = !part.next || (previous && part.scanned.includes(previous));
    const files = [...new Map([...value.files, ...part.files].map((f) => [f.id, f])).values()];
    const next = {
      files,
      after: done ? null : part.next,
      previous: done ? null : previous,
      first,
      checked: done ? Date.now() : value.checked,
    };
    await put(key, JSON.stringify(next), {
      access: "private",
      addRandomSuffix: false,
      contentType: "application/json",
      ...(version ? { ifMatch: version, allowOverwrite: true } : { allowOverwrite: false }),
    }).catch(async (err) => {
      // A simultaneous create can report a generic already-exists error.
      if (!version && (await head(key).catch(() => null))) throw new BlobPreconditionFailedError();
      throw err;
    });
    return view(next);
  } catch (e) {
    return fail(e instanceof BlobPreconditionFailedError ? 409 : 503);
  }
}
export const GET = index;
export const POST = index;
