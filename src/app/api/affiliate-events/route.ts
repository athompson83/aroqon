import { NextRequest } from "next/server";
import { validate, permitted } from "@/lib/affiliate-events";
import { recordAffiliateEvent } from "@/lib/hq";
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin") ?? "";
  const len = Number(req.headers.get("content-length"));
  if (!permitted(origin).length || !Number.isInteger(len) || len < 1 || len > 150)
    return new Response(null, { status: 403 });
  const data = validate(req.headers, await req.text());
  if (!data) return new Response(null, { status: 400 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Cache-Control": "no-store",
  };
  try {
    if (!(await recordAffiliateEvent(data))) return new Response(null,{status:422,headers});
    return new Response(null, { status: 204, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
