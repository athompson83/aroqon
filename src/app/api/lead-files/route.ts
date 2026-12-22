import { z } from "zod";
import { list, get, head, BlobNotFoundError } from "@vercel/blob";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { isOwner } from "@/lib/auth";
import { senderList } from "@/lib/compose-backend";
import { readOutreach } from "@/lib/hq";
import {
  accountEmail,
  descriptor,
  fileType,
  filename,
  folder,
  prefix,
  uploadInput,
  type LeadFile,
} from "@/lib/lead-file-schema";

export const dynamic = "force-dynamic";
const privacy = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; media-src 'self'; img-src 'self'",
};
function failure(status: number, extra: Record<string, string> = {}) {
  return new Response(null, { status, headers: { ...privacy, ...extra } });
}

// A grant is short-lived, cannot overwrite, and only permits one exact path and media type.
// File bytes travel directly from the owner's browser to private storage.
export async function POST(req: Request) {
  if (!(await isOwner())) return failure(401);
  if (
    req.headers.get("origin") !== new URL(req.url).origin ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return failure(403);
  if (Number(req.headers.get("content-length")) > 4096) return failure(413);
  const input = uploadInput.safeParse(await req.json().catch(() => null));
  if (!input.success) return failure(400);
  const { lead, name, size } = input.data;
  try {
    const email = accountEmail(lead);
    const draftFolder = lead.startsWith("mail-") && z.uuid().safeParse(lead.slice(5)).success;
    if (email) {
      if (!senderList().includes(email)) return failure(404);
    } else if (
      !draftFolder &&
      !lead.startsWith("inquiry:") &&
      !(await readOutreach()).some((row) => row.id === lead)
    )
      return failure(404);
    const token = await generateClientTokenFromReadWriteToken({
      pathname: prefix(lead) + name,
      allowedContentTypes: [fileType(name)],
      maximumSizeInBytes: size,
      validUntil: Date.now() + 15 * 60_000,
      addRandomSuffix: false,
      allowOverwrite: false,
    });
    return Response.json({ token }, { headers: privacy });
  } catch {
    return failure(503);
  }
}

async function contents(root: string) {
  const files: LeadFile[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: root, limit: 1000, cursor });
    for (const item of page.blobs) {
      if (!item.pathname.startsWith(root)) continue;
      const name = item.pathname.slice(root.length);
      const data = descriptor.safeParse({
        id: name,
        name,
        type: fileType(name),
        size: item.size,
        createdAt: item.uploadedAt.toISOString(),
      });
      if (data.success) files.push(data.data);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  // Feature the full-length cut first, then alternates and downloads.
  files.sort((a, b) => b.size - a.size || a.name.localeCompare(b.name));
  return Response.json(files, { headers: privacy });
}

// Never use an uploader-supplied MIME type or allow active image formats.
const previewTypes = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
function mediaHeaders(name: string, download: boolean) {
  const type = fileType(name);
  const disposition = !download && previewTypes.has(type) ? "inline" : "attachment";
  const fallback = name.replace(/[^A-Za-z0-9 ._()-]/g, "_");
  return new Headers({
    ...privacy,
    "Accept-Ranges": "bytes",
    "Content-Type": type,
    "Content-Disposition":
      disposition +
      '; filename="' +
      fallback +
      "\"; filename*=UTF-8''" +
      encodeURIComponent(name).replace(/'/g, "%27"),
  });
}
async function serve(req: Request) {
  if (!(await isOwner())) return failure(401);
  const params = new URL(req.url).searchParams;
  const lead = folder.safeParse(params.get("lead"));
  if (!lead.success) return failure(400);
  const root = prefix(lead.data);
  try {
    if (!params.has("file")) return await contents(root);
    const parsed = filename.safeParse(params.get("file"));
    if (!parsed.success) return failure(400);
    const name = parsed.data;
    const path = root + name;
    const headers = mediaHeaders(name, params.get("download") === "1");
    const range = req.headers.get("range");
    if (req.method === "HEAD" || range) {
      const meta = await head(path);
      if (req.method === "HEAD") {
        headers.set("Content-Length", String(meta.size));
        return new Response(null, { headers });
      }
      const match = /^bytes=(\d{0,15})-(\d{0,15})$/.exec(range!);
      if (
        !match ||
        (!match[1] && !Number(match[2])) ||
        Number(match[1]) >= meta.size ||
        (match[1] && match[2] && Number(match[1]) > Number(match[2]))
      )
        return failure(416, { "Content-Range": "bytes */" + meta.size });
    }
    const result = await get(path, {
      access: "private",
      abortSignal: req.signal,
      headers: range ? { Range: range } : undefined,
    });
    if (!result?.stream) return failure(404);
    // The SDK exposes partial responses through the upstream headers.
    const partial = result.headers.get("content-range");
    if (partial) headers.set("Content-Range", partial);
    const length = result.headers.get("content-length");
    if (length) headers.set("Content-Length", length);
    return new Response(result.stream, { status: partial ? 206 : 200, headers });
  } catch (error) {
    return failure(error instanceof BlobNotFoundError ? 404 : 503);
  }
}
export const GET = serve;
export const HEAD = serve;
