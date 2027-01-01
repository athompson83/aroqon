import { expect, it } from "vitest";
import { signal, properties } from "../src/lib/human";
import { batch, pulse, sites } from "../src/lib/reach";

it("accepts only known aggregate events", () => {
  expect(sites.has("https://www.masteringcardiology.com")).toBe(true);
  expect(sites.has("https://www.masteringcardiology.com.example.org")).toBe(false);
  expect(pulse.safeParse({ channel: "google", kind: "view" }).success).toBe(true);
  expect(pulse.safeParse({ channel: "google", kind: "view", url: "private" }).success).toBe(false);
  expect(pulse.safeParse({ channel: "google", kind: "sale" }).success).toBe(false);
});
it("rejects incomplete or negative daily totals", () => {
  expect(batch.safeParse({ web: [], reports: [] }).success).toBe(false);
  expect(
    batch.safeParse({ web: [["2026-12-18", "demo", -1, 0, 0, 0, 0, 0]], reports: [] }).success,
  ).toBe(false);
});

it("isolates Scrubs & Shears activity and rejects identifiable routes", () => {
  const site = "scrubs-and-shears";
  expect(sites.get("https://scrubsandshears.com")).toBe(site);
  expect(sites.get("https://www.scrubsandshears.com")).toBe(site);
  expect(sites.has("https://scrubsandshears.com.example.org")).toBe(false);
  expect(properties[site]).toBe("Scrubs & Shears");
  const event = { v: 2, kind: "view", channel: "direct", gap: 29 };
  for (const page of ["/notebook.html", "/guide-shock.html", "/drug-vancomycin.html"]) {
    expect(signal.safeParse({ ...event, page }).success).toBe(true);
  }
  expect(signal.safeParse({ ...event, page: "/progress.html?user=test" }).success).toBe(false);
  for (const kind of ["quiz_start", "quiz_complete", "referral_click"]) {
    expect(pulse.safeParse({ channel: "direct", kind }).success).toBe(true);
    expect(pulse.safeParse({ channel: "direct", kind, score: 1 }).success).toBe(false);
  }
});
