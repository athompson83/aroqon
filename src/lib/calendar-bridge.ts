import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "./env";
import { calendarConnection } from "./hq";

const mac = (key: string, data: string) =>
  createHmac("sha256", key).update(data, "utf8").digest("hex");
// The script never receives the session key or database key. Unpairing
// invalidates this derived key even if the previous script is still installed.
export function bridgeKey(pairing: string) {
  return mac(env().HQ_SESSION_SECRET, "partnerships/google-calendar/v1/" + pairing);
}
export const signedMessage = z.strictObject({
  ts: z.number().int().positive(),
  nonce: z.uuid(),
  body: z.string().min(1).max(100000),
  mac: z.string().regex(/^[a-f0-9]{64}$/),
});

export function authenticated(input: z.infer<typeof signedMessage>, key: string, now = Date.now()) {
  if (Math.abs(now - input.ts) > 90000) return false;
  const expected = mac(key, ["hq-v1", input.ts, input.nonce, input.body].join("\n"));
  return timingSafeEqual(Buffer.from(input.mac, "hex"), Buffer.from(expected, "hex"));
}

export function endpointId(url: string) {
  return /^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]{25,180})\/exec$/.exec(
    url.trim(),
  )?.[1];
}

// Outbound requests can only wake the worker. It fetches its own work after
// authenticating, so the wake contains no schedule, addresses or authority.
export async function wakeCalendar(testDeployment?: string) {
  try {
    const c = await calendarConnection();
    const deployment = testDeployment || c?.deployment;
    if (!c || !deployment || !/^[A-Za-z0-9_-]{25,180}$/.test(deployment)) return false;
    const body = "wake",
      ts = Date.now(),
      nonce = randomUUID();
    const signature = mac(bridgeKey(c.pairing), ["wake-v1", ts, nonce, body].join("\n"));
    const response = await fetch("https://script.google.com/macros/s/" + deployment + "/exec", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ts, nonce, body, mac: signature }),
      redirect: "manual",
      signal: AbortSignal.timeout(24000),
      cache: "no-store",
    });
    if (testDeployment) return (await calendarConnection())?.wake === nonce;
    // Google ContentService redirects to a one-time response URL after execution.
    return (
      response.ok ||
      (response.status === 302 &&
        response.headers.get("location")?.startsWith("https://script.googleusercontent.com/") ===
          true)
    );
  } catch {
    return false;
  }
}
