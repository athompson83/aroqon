import { it, expect } from "vitest";
import { summarize, keys, signal, prefix, sourceFor } from "../src/lib/human";
const site = "master-the-nremt",
  source = sourceFor(site);
function row(day: string, k: string, value = 1) {
  return { day, source, label: prefix(day) + k, value };
}
const a = "2026-12-18",
  b = "2026-12-19",
  c = "2026-12-20";
it("counts each visitor once across dates with a separate engagement history", () => {
  const rows = [
    row(a, "visit 29"),
    row(b, "visit 1"),
    row(b, "active 29"),
    row(c, "active 1"),
    row(c, "visit 1"),
    row(c, "visit 3"),
    row(c, "unknown"),
    row(c, "views", 3),
  ];
  expect(summarize(rows, site, c, 3)).toMatchObject({
    visitors: 2,
    fresh: 1,
    returning: 1,
    engaged: 1,
    unknown: 1,
  });
  expect(summarize(rows, site, c, 1)).toMatchObject({
    visitors: 2,
    returning: 2,
    fresh: 0,
    engaged: 1,
  });
  expect(summarize(rows, "masteringcardiology", c, 1).visitors).toBe(0);
});
it("never guesses sales, counts a verified zero and keeps partial rates blank", () => {
  const rows = [
    row(b, "views"),
    row(c, "views"),
    row(c, "visit 29", 4),
    row(c, "amazon"),
    { day: c, source: "Outcomes · " + site, label: "Subscriptions · 12-20", value: 1 },
    { day: c, source: "Outcomes · " + site, label: "Net revenue USD · 12-20", value: 0 },
  ];
  expect(summarize(rows, site, c, 1)).toMatchObject({
    signupRate: 25,
    orders: null,
    rpm: 0,
    books: 1,
  });
  expect(summarize(rows, site, c, 2).signupRate).toBeNull();
});
it("only permits fixed anonymous counters", () => {
  const e = { kind: "view", channel: "newsletter", v: 2, page: "/books", gap: -1 };
  expect(keys(signal.parse(e))).toEqual(["views", "page /books", "via newsletter", "unknown"]);
  for (const v of [
    { kind: "sale" },
    { page: "/books?private" },
    { v: 3 },
    { user: "x" },
    { gap: 30 },
  ])
    expect(signal.safeParse({ ...e, ...v }).success).toBe(false);
});

it("filters Scrubs & Shears activity by selected dates and site", () => {
  const nursing = "scrubs-and-shears";
  const events = ["quiz_start", "quiz_complete", "download", "referral_click", "amazon"];
  const rows = events.flatMap((kind) => [
    { ...row(a, kind, 3), source: sourceFor(nursing) },
    { ...row(b, kind), source: sourceFor(nursing) },
    row(b, kind, 5),
  ]);
  const day = summarize(rows, nursing, b, 1);
  expect(day.actions).toEqual({ quiz_start: 1, quiz_complete: 1, download: 1, referral_click: 1 });
  expect(day.books).toBe(1);
  expect(summarize(rows, nursing, b, 2).actions.download).toBe(4);
  expect(summarize(rows, nursing, c, 1).actions.download).toBe(0);
});
