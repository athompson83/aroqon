import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { checkTracking } from "./hq";
import { env } from "./env";

export const scrubsOrigin = "https://scrubsandshears.com";

// A signed, short-lived diagnostic envelope is deliberately invalid as a normal event.
// Neither a missing header nor a deployment running an earlier handler can count it.
export function probeSignature(
  route: string,
  raw: string,
  timestamp: string,
  origin = scrubsOrigin,
) {
  return createHmac("sha256", env().HQ_SESSION_SECRET)
    .update(["tracking-v2", origin, route, timestamp, raw].join("\n"))
    .digest("hex");
}
export function unwrapProbe(req: Request, raw: string): string | null {
  const signature = req.headers.get("x-hq-probe");
  const ts = req.headers.get("x-hq-time");
  if (signature === null && ts === null) return raw;
  if (
    !signature ||
    !ts ||
    !/^\d{13}$/.test(ts) ||
    Math.abs(Date.now() - Number(ts)) > 60000 ||
    ![
      scrubsOrigin,
      "https://masterthenremt.com",
      "https://www.masteringcardiology.com",
      "https://www.theresuscitationist.com",
    ].includes(req.headers.get("origin") ?? "") ||
    !/^[a-f0-9]{64}$/.test(signature)
  )
    return null;
  const expected = probeSignature(new URL(req.url).pathname, raw, ts, req.headers.get("origin")!);
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const envelope = JSON.parse(raw);
    return envelope?.check && typeof envelope.check === "object"
      ? JSON.stringify(envelope.check)
      : null;
  } catch {
    return null;
  }
}

export async function probeResponse(
  req: Request,
  site: string,
  family: string,
  event: Record<string, unknown>,
) {
  const ok = await checkTracking(site, family, event).catch(() => false);
  return new Response(null, {
    status: ok ? 204 : 503,
    headers: {
      "Cache-Control": "no-store",
      "X-HQ-Probe-Result": ok ? "rolled-back" : "failed",
      "Access-Control-Allow-Origin": req.headers.get("origin")!,
    },
  });
}
