import { sites } from "@/lib/reach";
import { probeResponse, scrubsOrigin, unwrapProbe } from "@/lib/scrubs-probe";
import { checkScrubsEvent } from "@/lib/hq";
import { NextRequest } from "next/server";
import { validate, permitted } from "@/lib/affiliate-events";
import { recordAffiliateEvent } from "@/lib/hq";
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin") ?? "";
  const len = Number(req.headers.get("content-length"));
  if (!permitted(origin).length || !Number.isInteger(len) || len < 1 || len > 150)
    return new Response(null, { status: 403 });
  const raw = unwrapProbe(req, await req.text());
  const data = raw && validate(req.headers, raw);
  if (!data) return new Response(null, { status: 400 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Cache-Control": "no-store",
  };
  try {
    if (req.headers.has("x-hq-probe")) {
      if (origin !== scrubsOrigin && !data.tag.startsWith("ap-nr-"))
        return probeResponse(req, sites.get(origin)!, "affiliate", data);
      const checked = await checkScrubsEvent(data);
      return new Response(null, {
        status: checked ? 204 : 503,
        headers: { ...headers, "X-HQ-Probe-Result": checked ? "rolled-back" : "failed" },
      });
    }
    if (!(await recordAffiliateEvent(data))) return new Response(null, { status: 422, headers });
    return new Response(null, { status: 204, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
