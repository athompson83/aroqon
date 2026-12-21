import { expect, it } from "vitest";
import { prefix, sourceFor } from "../src/lib/human";
import { dayBefore, reading, trafficDetail, change, trafficCsv } from "../src/lib/traffic-detail";
const site = "master-the-nremt",
  today = "2026-03-11";
const row = (ago: number, label: string, value = 1) => {
  const day = dayBefore(today, ago);
  return { day, source: sourceFor(site), label: prefix(day) + label, value };
};
it("keeps the live day separate from the last complete day, including across DST", () => {
  const rows = [
    row(0, "views", 6),
    row(1, "views", 2),
    row(2, "views", 1),
    { ...row(0, "views", 11), source: sourceFor("masteringcardiology") },
  ];
  const live = trafficDetail(rows, site, today, 7, true);
  expect(live.end).toBe(today);
  expect(live.daily).toHaveLength(7);
  expect(live.totals.views).toBe(6);
  expect(change(live, "views")).toBeNull();
  const last = trafficDetail(rows, site, today, 1, false);
  expect(last.daily[4].day).toBe("2026-03-08");
  expect(last.totals.views).toBe(2);
  expect(change(last, "views")?.percent).toBe(100);
  expect(reading(last.totals, { field: "visitors" })).toBeNull();
});
it("keeps anonymous gaps and confirmed zero outcomes distinct on export", () => {
  const snapshot = trafficDetail(
    [
      row(1, "views", 2),
      row(1, "visit 29"),
      row(1, "page /"),
      row(1, "via direct", 2),
      { day: "2026-03-10", source: "Outcomes · " + site, label: "Book orders · 03-10", value: 0 },
    ],
    site,
    today,
    7,
    false,
  );
  expect(reading(snapshot.totals, { field: "channels", name: "social" })).toBe(0);
  expect(reading(snapshot.totals, { field: "paths", name: "/books" })).toBeNull();
  expect(reading(snapshot.daily[0].values, { field: "views" })).toBeNull();
  expect(reading(snapshot.totals, { field: "engaged" })).toBe(0);
  expect(snapshot.prior).toBeNull();
  expect(trafficCsv(snapshot).split("\r\n").at(-1)).toBe("2026-03-10,1,0,1,0,2,0,0,0,,0,");
});
it("uses deduplicated windows, withholds incomplete comparisons and never wraps history", () => {
  const rows = Array.from({ length: 28 }, (_, i) => [
    row(i + 1, "views"),
    row(i + 1, i === 27 ? "visit 29" : "visit 1"),
  ]).flat();
  const d = trafficDetail(rows, site, today, 7, false);
  expect(d.daily.map((x) => x.values.visitors)).toEqual([1, 1, 1, 1, 1, 1, 1]);
  expect(d.totals.visitors).toBe(1);
  expect(change(d, "visitors")?.previous).toBe(1);
  expect(trafficDetail(rows, site, today, 28, false).prior).toBeNull();
  expect(trafficDetail(rows.slice(0, 25), site, today, 7, false).prior).toBeNull();
});
