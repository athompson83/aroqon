"use server";
import { isOwner } from "@/lib/auth";
import { probeSignature } from "@/lib/scrubs-probe";

export async function runAtlasCheck() {
  if (!(await isOwner())) return [];
  const results: { label: string; ok: boolean }[] = [];
  for (const [origin, tag] of [
    ["https://masterthenremt.com", "ap-nr-feature"],
    ["https://scrubsandshears.com", "ap-rn-topics"],
  ]) {
    const path = "/api/affiliate-events";
    for (const kind of ["view", "preview", "card_click", "reader_click"]) {
      const ts = String(Date.now()),
        raw = JSON.stringify({ check: { tag, placement: tag, asin: "LULDY2K5RZ", kind } });
      let ok = false;
      try {
        const res = await fetch("https://hq.aroqon.com" + path, {
          method: "POST",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(4500),
          headers: {
            "content-type": "text/plain",
            origin,
            "user-agent": "Aroqon HQ diagnostics",
            "x-hq-probe": probeSignature(path, raw, ts, origin),
            "x-hq-time": ts,
          },
          body: raw,
        });
        ok =
          res.status === 204 &&
          res.headers.get("access-control-allow-origin") === origin &&
          res.headers.get("x-hq-probe-result") === "rolled-back";
      } catch {
        ok = false;
      }
      results.push({ label: origin.slice(8) + " · " + kind.replace("_", " "), ok });
    }
  }
  return results;
}
