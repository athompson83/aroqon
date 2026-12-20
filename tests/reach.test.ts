import { expect, it } from "vitest";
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
