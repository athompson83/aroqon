import { isOwner } from "@/lib/auth";
import { organizationRequest } from "@/lib/account-files";
import { FileConflict, listAccountFiles, saveFileChanges } from "@/lib/account-file-backend";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};
function failure(status: number, error: string) {
  return Response.json({ error }, { status, headers });
}

async function handle(req: Request) {
  try {
    if (!(await isOwner())) return failure(401, "Sign in to HQ first.");
    if (req.method !== "GET" && req.method !== "POST") return failure(405, "Method not allowed.");
    const origin = req.headers.get("origin");
    if (
      ((origin !== null || req.method === "POST") && origin !== new URL(req.url).origin) ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return failure(403, "Manage files from HQ.");
    if (req.method === "GET") return Response.json(await listAccountFiles(), { headers });

    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      return failure(415, "Expected JSON.");
    if (Number(req.headers.get("content-length")) > 512000)
      return failure(413, "Too many changes.");
    const body = await req.text();
    if (Buffer.byteLength(body) > 512000) return failure(413, "Too many changes.");
    const input = organizationRequest.safeParse(await new Response(body).json().catch(() => null));
    if (!input.success) return failure(400, "Check the file names, folders and accounts.");
    return Response.json(await saveFileChanges(input.data), { headers });
  } catch (err) {
    if (err instanceof FileConflict)
      return failure(409, "File organization changed. Refresh the file list and try again.");
    return failure(503, "Could not access the private file index. Please try again.");
  }
}

export const GET = handle;
export const POST = handle;
