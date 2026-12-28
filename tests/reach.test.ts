import { expect, it } from "vitest";
import { batch, pulse, sites } from "../src/lib/reach";
import { signal, properties } from "../src/lib/human";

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

it("allowlists exact nursing origin and aggregate learning events only", () => {
  expect(sites.get("https://scrubsandshears.com")).toBe("scrubs-and-shears");
  expect(sites.get("https://www.scrubsandshears.com")).toBe("scrubs-and-shears");
  expect(sites.has("https://scrubsandshears.com.example.org")).toBe(false);
  expect(properties["scrubs-and-shears"]).toBe("Scrubs & Shears");
  expect(signal.safeParse({v:2,kind:"view",channel:"youtube",page:"/nclex-practice.html",gap:29}).success).toBe(true);
  expect(signal.safeParse({v:2,kind:"view",channel:"youtube",page:"/private",gap:29}).success).toBe(false);
  expect(pulse.safeParse({kind:"quiz_complete",channel:"direct",score:80}).success).toBe(false);
  expect(pulse.safeParse({kind:"quiz_complete",channel:"direct"}).success).toBe(true);
});
