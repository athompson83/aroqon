import { it, expect } from "vitest";
import {
  parseCsv,
  csvHeader,
  totals,
  channels,
  rollover,
  currentTags,
  placementReview,
  placements,
  reviewViews,
  workspace,
  initial,
  link,
  audit,
} from "../src/lib/affiliates";
import catalog from "../src/lib/book-routes.json";
import { sites, validate } from "../src/lib/affiliate-events";
it("issues only registered links and validates all catalog mappings", () => {
  const active = [
    "arqecgtools-20",
    "arqecgbooks-20",
    "arqnremtkit-20",
    "arqnremtbooks-20",
    "arqresusgear-20",
    "arqresusbooks-20",
    "arqstudyyt-20",
  ];
  const legacy = [
    "ecgtools-20",
    "nremtkit-20",
    "resusstudyyt-20",
    "resushome-20",
    "resusbooks-20",
    "resusgear-20",
    "nremtbooks-20",
    "ecglabbooks-20",
    "theresuscitat-20",
    "resusecgvideo-20",
    "resusinsta-20",
    "resusletter-20",
    "groundexact-20",
    "captivatehq-20",
    "bjjflow-20",
    "the239guide-20",
    "aisignalhq-20",
    "riseswfl-20",
    "authorhubhq-20",
  ];
  const placementTags = [
    ...new Set(catalog.routes.filter((r) => r.tag.endsWith("-20")).map((r) => r.tag)),
  ];
  expect(placementTags).toContain("arqrnrhythm-20");
  expect(Object.keys(channels).sort()).toEqual([...active, ...legacy, ...placementTags].sort());
  expect(new Set(Object.values(rollover))).toEqual(new Set(active));
  for (const tag of [...active, ...placementTags]) {
    const url = new URL(placements[tag]);
    expect(url.protocol).toBe("https:");
    expect(sites[url.hostname.replace(/^www\./, "")]).toContain(tag);
  }
  for (const p of workspace.parse(initial).products)
    for (const id of new Set([...p.tags, ...currentTags(p.tags)]))
      expect(audit(link(p.asin, id), id, initial.products)).toMatch(/^Matches/);
  expect(() => link("B0HTDCRG5L", "onamzadamth04-20")).toThrow();
});
const eventRow = (
  tag: string,
  views: number,
  clicks: number,
  month = "2027-01",
  asin = "B0HRSC53RD",
) => ({ asin, tag, views, clicks, month });
it("prioritizes no clicks only after 100 views on the same active ID in the same month", () => {
  const one = "arqecgbooks-20",
    two = "arqnremtbooks-20",
    old = "ecglabbooks-20";
  expect(reviewViews).toBe(100);
  const result = placementReview(
    [
      eventRow(old, 600, 0),
      eventRow(one, 99, 0),
      eventRow(one, 40, 4, "2026-12"),
      eventRow(two, 60, 0),
      eventRow(two, 40, 0, "2027-01", "B0HRSBPYJ6"),
    ],
    [old, one, two, two],
    "2027-01",
  );
  expect(result).toMatchObject([
    { tag: two, state: "zero", current: { views: 100, clicks: 0, rate: 0 } },
    { tag: one, state: "gathering", current: { views: 99, clicks: 0 } },
    { tag: old, state: "archive" },
  ]);
});
it("compares click rates only across adjacent months with enough views, including January", () => {
  const tag = "arqstudyyt-20";
  const state = (views: number, month = "2026-12") =>
    placementReview([eventRow(tag, views, 3, month), eventRow(tag, 200, 4)], [tag], "2027-01")[0]
      .state;
  expect(state(100)).toBe("decline");
  expect(state(150)).toBe("measured");
  expect(state(99)).toBe("measured");
  expect(state(100, "2026-11")).toBe("measured");
});
it("keeps absent rows distinct from measured zeroes and avoids rates without views", () => {
  const tag = "arqecgtools-20";
  for (const rows of [null, [], [eventRow(tag, 300, 5, "2026-12")]])
    expect(placementReview(rows, [tag], "2027-01")[0]).toMatchObject({
      state: "missing",
      current: null,
    });
  expect(placementReview([eventRow(tag, 0, 0)], [tag], "2027-01")[0]).toMatchObject({
    state: "missing",
    current: { views: 0, clicks: 0, rate: null },
  });
});
it("rejects stale or misleading URLs", () => {
  const t = "resusbooks-20",
    url = link("B0HRSC53RD", t);
  for (const s of [
    url.replace(".com", ".com.example.org"),
    url.split("?")[0],
    url + "&tag=" + t,
    url.replace(t, "resusgear-20"),
    "invalid",
  ])
    expect(audit(s, t, initial.products)).not.toMatch(/^Matches/);
});
it("handles returns, zero clicks and rejects duplicates", () => {
  const row = "2026-12,resusbooks-20,0,0,1,-1.25";
  const csv = csvHeader + "\n" + row;
  expect(totals(parseCsv(csv))).toMatchObject({ cents: -125, epc: null, conversion: null });
  expect(() => parseCsv(csv + "\n" + row)).toThrow();
  expect(() => parseCsv(csv.replace("2026-12", "2026-13"))).toThrow();
  expect(() => parseCsv(csv.replace("resusbooks", "invalid"))).toThrow();
});

import { drafts, pilotVideos } from "../src/lib/affiliates";
it("associates all draft copy with an issued ID and preserves the five distinct pilot videos", () => {
  expect(drafts.every(([id]) => Object.hasOwn(channels, id))).toBe(true);
  expect(new Set(pilotVideos.map(([, v]) => v)).size).toBe(5);
});

it("accepts only allowed origins, matching channels and strict event fields", () => {
  const h = new Headers({
    origin: "https://www.masteringcardiology.com",
    "content-type": "text/plain;charset=UTF-8",
    "sec-fetch-mode": "cors",
    "user-agent": "Mozilla/5.0",
  });
  const e = { tag: "ecgtools-20", asin: "B011NT5HIQ", kind: "click" };
  const json = JSON.stringify(e);
  expect(validate(h, json)).toEqual(e);
  for (const change of [
    { tag: "nremtkit-20" },
    { kind: "sale" },
    { email: "private" },
    { asin: "abc" },
  ])
    expect(validate(h, JSON.stringify({ ...e, ...change }))).toBeNull();
  for (const [k, v] of [
    ["origin", "https://masteringcardiology.com.invalid"],
    ["origin", "http://masteringcardiology.com"],
    ["user-agent", "Googlebot"],
    ["dnt", "1"],
    ["sec-gpc", "1"],
    ["sec-fetch-mode", "navigate"],
  ]) {
    const head = new Headers(h);
    head.set(k, v);
    expect(validate(head, json)).toBeNull();
  }
  expect(workspace.parse({ ...initial, royalties: { "2026-12": 235 } }).royalties).toEqual({
    "2026-12": 235,
  });
});

import { amazonPreview } from "../src/lib/affiliates";
it("maps Amazon US tracking totals by header and never infers hidden sales", () => {
  const h =
    "Tracking ID\tClicks\nIndirect Items Ordered\tDirect Items Ordered\tItems Ordered\tProduct Conversion Rate\tOrdered Revenue\tDirect Conversion Rate\tCommission Rate\tItems Shipped\tItems Returned\tItems Shipped Revenue\tItems Shipped Earnings\tItems Returned Revenue\tItems Returned Earnings\tTotal Earnings\tBonus";
  const row =
    "nremtkit-20 1,205 1 2 3 0.25% $100.00 0.16% 3.00% 2 0 $75.00 $2.25 $0.00 $0.00 $2.25 $0.00";
  const hidden = "resusecgvideo-20 28 " + "- ".repeat(14) + "$0.00";
  const data = amazonPreview(
    [h, hidden, row, row.replace("nremtkit-20", "Other")].join("\n"),
    "2026-12",
  );
  expect(data.skipped).toHaveLength(2);
  expect(data.rows).toEqual([
    { month: "2026-12", tag: "nremtkit-20", clicks: 1205, ordered: 3, shipped: 2, cents: 225 },
  ]);
  expect(amazonPreview(h + " " + hidden, "2026-12").rows).toEqual([]);
  expect(() =>
    amazonPreview(h.replace("Total Earnings", "Revenue") + " " + row, "2026-12"),
  ).toThrow();
  expect(() => amazonPreview(h + " " + row + " " + row, "2026-12")).toThrow();
});
