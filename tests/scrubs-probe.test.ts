import { it, expect, vi } from "vitest";
import { probeSignature, scrubsOrigin } from "../src/lib/scrubs-probe";
import { POST as reach } from "../src/app/api/reach/route";
import { POST as books } from "../src/app/api/affiliate-events/route";
import { NextRequest } from "next/server";
const stub = vi.hoisted(() => ({
  recordAffiliateEvent: vi.fn(),
  recordScrubsEvent: vi.fn(),
  checkScrubsEvent: vi.fn(async () => true),
}));
vi.mock("../src/lib/hq", () => stub);
vi.mock("../src/lib/env", () => ({ env: () => ({ HQ_SESSION_SECRET: "local-only-check" }) }));
for (const [route, body] of [
  ["/api/reach", { kind: "quiz_start", channel: "direct" }],
  [
    "/api/affiliate-events",
    { kind: "click", tag: "ap-rn-feature", placement: "ap-rn-feature", asin: "LULDY2K5RZ" },
  ],
] as const) {
  it("keeps test events out of live metrics on " + route, async () => {
    vi.clearAllMocks();
    const raw = JSON.stringify({ check: body });
    const run = async (mode: string) => {
      const ts = String(Date.now() - (mode === "expired" ? 90000 : 0));
      const headers = new Headers({
        "content-type": "text/plain",
        "content-length": String(raw.length),
        origin: scrubsOrigin,
        "user-agent": "Aroqon HQ diagnostics",
        "sec-fetch-mode": "cors",
      });
      if (mode !== "missing") {
        headers.set("x-hq-probe", probeSignature(route, mode === "changed" ? "{}" : raw, ts));
        headers.set("x-hq-time", ts);
      }
      const req = new NextRequest("https://hq.aroqon.com" + route, {
        method: "POST",
        body: raw,
        headers,
      });
      return route === "/api/reach" ? reach(req) : books(req);
    };
    for (const mode of ["missing", "expired", "changed"]) expect((await run(mode)).ok).toBe(false);
    expect(stub.checkScrubsEvent).not.toHaveBeenCalled();
    const res = await run("valid");
    expect(res.headers.get("x-hq-probe-result")).toBe("rolled-back");
    expect(stub.checkScrubsEvent).toHaveBeenCalledWith(body);
    expect(stub.recordAffiliateEvent).not.toHaveBeenCalled();
    expect(stub.recordScrubsEvent).not.toHaveBeenCalled();
  });
}
