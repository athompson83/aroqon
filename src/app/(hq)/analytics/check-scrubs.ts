"use server";
import catalog from "@/lib/book-routes.json";
import { isOwner } from "@/lib/auth";
import { probeSignature, scrubsOrigin } from "@/lib/scrubs-probe";

export async function runScrubsCheck() {
  if (!(await isOwner())) return [];
  // Fixed synthetic values only. No session or browser information is forwarded.
  const items: [string, Record<string, unknown>][] = [
    [
      "Gallery view",
      { v: 2, channel: "direct", kind: "view", page: "/anatomy-coloring-books.html", gap: 29 },
    ],
    ["Engagement", { v: 2, channel: "direct", kind: "engaged", page: "/notebook.html", gap: 29 }],
    ["Quiz start", { channel: "direct", kind: "quiz_start" }],
    ["Quiz completion", { channel: "direct", kind: "quiz_complete" }],
    ["PDF click", { channel: "direct", kind: "download" }],
    ["Companion link", { channel: "direct", kind: "referral_click" }],
    [
      "Amazon click",
      { v: 2, channel: "direct", kind: "amazon", page: "/guide-heart-rhythm.html", gap: 0 },
    ],
  ];
  for (const kind of ["view", "click"]) {
    items.push([
      "Rhythm book " + kind,
      { kind, tag: "arqrnrhythm-20", placement: "rn-rhythm", asin: "B0HRSBPYJ6" },
    ]);
    const placements = catalog.routes.filter(
      (r) => r.site === "scrubsandshears.com" && r.tag.startsWith("ap-rn-"),
    );
    for (const [i, r] of placements.entries()) {
      const asin = r.skus[i % r.skus.length];
      items.push([r.label + " · " + kind, { kind, tag: r.tag, placement: r.placement, asin }]);
    }
  }
  const results: { label: string; ok: boolean }[] = [];
  for (let i = 0; i < items.length; i += 3) {
    results.push(
      ...(await Promise.all(
        items.slice(i, i + 3).map(async ([label, check]) => {
          const path = "tag" in check ? "/api/affiliate-events" : "/api/reach";
          const raw = JSON.stringify({ check });
          const ts = String(Date.now());
          try {
            const res = await fetch("https://hq.aroqon.com" + path, {
              method: "POST",
              cache: "no-store",
              redirect: "error",
              signal: AbortSignal.timeout(5000),
              headers: {
                "content-type": "text/plain",
                origin: scrubsOrigin,
                "user-agent": "Aroqon HQ diagnostics",
                "x-hq-time": ts,
                "x-hq-probe": probeSignature(path, raw, ts),
              },
              body: raw,
            });
            return {
              label,
              ok:
                res.status === 204 &&
                res.headers.get("access-control-allow-origin") === scrubsOrigin &&
                res.headers.get("x-hq-probe-result") === "rolled-back",
            };
          } catch {
            return { label, ok: false };
          }
        }),
      )),
    );
  }
  return results;
}
