import { expect, it } from "vitest";
import { asReport, reviewSchema, windows } from "@/lib/youtube";
const sample = {
  end: "2025-12-01",
  views: 184,
  hours: 16,
  net: -2,
  revenue: 10.23,
  shorts: 0,
  ctr: 3.3,
  notes: "Test snapshot",
};
it("saves a weekly report without closing signals or inventing missing sales", () => {
  const p = asReport(reviewSchema.parse(sample));
  expect(p.complete).toBe(false);
  expect(p.reports[0].kind).toBe("weekly");
  expect(p.metrics).toHaveLength(6);
  expect(p.metrics.find((m) => m.metric === "youtube.ctr_28d")?.value).toBeCloseTo(0.033);
  const rows = p.metrics.map((m, i) => ({
    ...m,
    as_of: m.as_of!,
    unit: m.unit!,
    source: p.source,
    project_slug: null,
    id: i,
  }));
  const history = windows([...rows, ...rows]);
  expect(history).toHaveLength(1);
  expect(history[0].revenue).toBe(10.23);
  expect(history[0].sales).toBeUndefined();
  expect(history[0].shorts).toBe(0);
  expect(asReport({ ...sample, siteUsd: 10 }).metrics.at(-1)?.metric).toBe("youtube.siteusd_28d");
});
it("rejects impossible percentages, future dates and unexpected fields", () => {
  for (const invalid of [
    { ctr: 105 },
    { views: -10 },
    { end: "2999-01-01" },
    { siteUsd: "" },
    { source: "another" },
  ])
    expect(reviewSchema.safeParse({ ...sample, ...invalid }).success).toBe(false);
});
