import { isOwner } from "@/lib/auth";
import { composeRequest } from "@/lib/compose-schema";
import { ComposeError, draftsList, editDraft, senderList } from "@/lib/compose-backend";

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};
function failure(status: number, error: string) {
  return Response.json({ error }, { status, headers });
}

async function handle(req: Request) {
  try {
    if (!(await isOwner())) return failure(401, "Sign in to HQ first.");
    if (req.method !== "GET" && req.method !== "POST") return failure(405, "Method not allowed.");
    const origin = req.headers.get("origin");
    if ((origin || req.method === "POST") && origin !== new URL(req.url).origin)
      return failure(403, "Use Aroqon HQ to manage drafts.");
    if (req.method === "GET")
      return Response.json({ senders: senderList(), drafts: await draftsList() }, { headers });
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      return failure(415, "Expected JSON.");
    if (Number(req.headers.get("content-length")) > 512000) return failure(413, "Draft too large.");
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 512000) return failure(413, "Draft too large.");
    const input = composeRequest.safeParse(await new Response(raw).json().catch(() => null));
    if (!input.success) return failure(400, "Check the draft, address fields and file names.");
    return Response.json(await editDraft(input.data), { headers });
  } catch (err) {
    if (err instanceof ComposeError) return failure(err.status, err.message);
    return failure(503, "Could not access private mail storage. Refresh your drafts.");
  }
}
export const GET = handle;
export const POST = handle;
