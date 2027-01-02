import { it, expect, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { checkedSite, runTracking } from "../src/lib/tracking-checks";
import { GET } from "../src/app/api/tracking-checks/route";
import { POST as reach } from "../src/app/api/reach/route";
import { POST as affiliate } from "../src/app/api/affiliate-events/route";
import { POST as practice } from "../src/app/api/practice-events/route";
import { POST as nremt } from "../src/app/api/nremt-events/route";

const stubs = vi.hoisted(() => ({
  checkTracking: vi.fn(async () => true),
  checkScrubsEvent: vi.fn(async () => true),
  trackingStatus: vi.fn(async () => ({ total: 1 })),
  countPractice: vi.fn(async () => false),
}));
vi.mock("../src/lib/hq", () => stubs);
vi.mock("../src/lib/env", () => ({ env: () => ({ HQ_SESSION_SECRET: "isolated" }) }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("rejects unauthorized schedules", async () => {
  vi.stubEnv("CRON_SECRET", "isolated");
  expect((await GET(new Request("https://hq.aroqon.com/api/tracking-checks"))).status).toBe(403);
  expect(stubs.trackingStatus).not.toHaveBeenCalled();
});

it.each(checkedSite.options)("accepts only signed, rollback-only cases on %s", async (site) => {
  vi.stubEnv("NREMT_EVENT_KEY", "x".repeat(45));
  const invalid: number[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const handler = url.includes("practice-events")
      ? practice
      : url.includes("affiliate-events")
        ? affiliate
        : url.includes("nremt-events")
          ? nremt
          : reach;
    const headers = new Headers(options.headers);
    headers.set("content-length", String(String(options.body).length));
    headers.set("sec-fetch-mode", "cors");
    for (const variant of ["stripped", "changed"]) {
      const altered = new Headers(headers);
      if (variant === "stripped") {
        altered.delete("x-hq-probe");
        altered.delete("x-hq-time");
      } else
        altered.set(
          "origin",
          site === "masteringcardiology"
            ? "https://masterthenremt.com"
            : "https://www.masteringcardiology.com",
        );
      invalid.push(
        (
          await handler(
            new NextRequest(url, { method: "POST", body: options.body, headers: altered }),
          )
        ).status,
      );
    }
    return handler(new NextRequest(url, { method: "POST", body: options.body, headers }));
  });
  const results = await runTracking(site);
  expect(results.filter((r) => !r.ok)).toEqual([]);
  expect(results.length).toBeGreaterThan(30);
  expect(invalid).toHaveLength(results.length * 2);
  expect(invalid.every((code) => code === 400 || code === 403)).toBe(true);
  expect(stubs.checkTracking.mock.calls.length + stubs.checkScrubsEvent.mock.calls.length).toBe(
    results.length,
  );
  expect(stubs.countPractice).not.toHaveBeenCalled();
});
it("reports a rejected practice write", async () => {
  const body = JSON.stringify({ kind: "answer", source: "organic" });
  const res = await practice(
    new Request("https://hq.aroqon.com/api/practice-events", {
      method: "POST",
      body,
      headers: {
        origin: "https://www.theresuscitationist.com",
        "content-type": "text/plain",
        "sec-fetch-mode": "cors",
        "content-length": String(body.length),
      },
    }),
  );
  expect(res.status).toBe(503);
});

import { middleware } from "../src/middleware";
it("routes cron and outcome reports to their own authentication, leaving other routes private", async () => {
  for (const [path, method] of [
    ["tracking-checks", "GET"],
    ["nremt-events", "POST"],
  ]) {
    const req = new NextRequest("https://hq.aroqon.com/api/" + path, { method });
    expect((await middleware(req)).headers.get("x-middleware-next")).toBe("1");
    expect((await (method === "GET" ? GET : nremt)(req)).status).toBe(403);
  }
  const req = new NextRequest("https://hq.aroqon.com/api/nremt-events");
  expect((await middleware(req)).status).toBe(307);
});
