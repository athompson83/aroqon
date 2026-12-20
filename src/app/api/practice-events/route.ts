import { POST as handleReach } from "../reach/route";
import { parseCampaign } from "@/lib/practice";
import { countPractice } from "@/lib/hq";
export async function POST(req: Request) {
  const len = Number(req.headers.get("content-length"));
  // The Resuscitationist's content policy already allows this exact destination.
  if (
    req.headers.get("origin")?.match(/^https:\/\/(www\.)?theresuscitationist\.com$/) &&
    req.url.endsWith("?audience=2")
  )
    return handleReach(req);
  if (!Number.isInteger(len) || len < 1 || len > 120) return new Response(null, { status: 400 });
  const e = parseCampaign(req.headers, await req.text());
  if (!e) return new Response(null, { status: 403 });
  const headers = {
    "Access-Control-Allow-Origin": req.headers.get("origin")!,
    Vary: "Origin",
    "Cache-Control": "no-store",
  };
  try {
    await countPractice(e.source, e.kind);
    return new Response(null, { status: 204, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
