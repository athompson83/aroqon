import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

export const scrubsOrigin = "https://scrubsandshears.com";

// A signed, short-lived diagnostic envelope is deliberately invalid as a normal event.
// Neither a missing header nor a deployment running an earlier handler can count it.
export function probeSignature(route: string, raw: string, timestamp: string) {
  return createHmac("sha256", env().HQ_SESSION_SECRET)
    .update(["scrubs-check-v1", route, timestamp, raw].join("\n"))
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
    (req.headers.get("origin") !== scrubsOrigin &&
      !(
        new URL(req.url).pathname === "/api/affiliate-events" &&
        req.headers.get("origin") === "https://masterthenremt.com"
      )) ||
    !/^\w{64}$/.test(signature)
  )
    return null;
  const expected = probeSignature(new URL(req.url).pathname, raw, ts);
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
