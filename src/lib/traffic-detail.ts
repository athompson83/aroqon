import { epoch, sourceFor, summarize } from "./human";

type Reports = Parameters<typeof summarize>[0];
export type Totals = ReturnType<typeof summarize>;
export type Measure = "visitors" | "engaged" | "fresh" | "returning" | "views";
export type Breakdown = "paths" | "channels";
export type Selection = { field: Measure } | { field: Breakdown; name: string };
export const labels: Record<Measure, string> = {
  visitors: "Unique visitors",
  engaged: "Engaged · 15s+",
  fresh: "New visitors",
  returning: "Returning",
  views: "Pageviews",
};

export function dayBefore(date: string, days: number) {
  return new Date((epoch(date) - days) * 86400000).toISOString().slice(0, 10);
}

// A missing daily counter is not a measured zero. A page / source with no
// hits is zero only when its complete breakdown matches the view counter.
export function reading(totals: Totals, selection: Selection): number | null {
  if (!totals.observed) return null;
  if ("name" in selection) {
    const rows = totals[selection.field];
    const match = rows.find(([name]) => name === selection.name);
    if (match) return match[1];
    return rows.reduce((sum, [, value]) => sum + value, 0) === totals.views ? 0 : null;
  }
  return selection.field === "views" || totals.visitors ? totals[selection.field] : null;
}

export function trafficDetail(
  reports: Reports,
  site: string,
  today: string,
  days: number,
  live: boolean,
) {
  const span = live ? 1 : days;
  const end = dayBefore(today, live ? 0 : 1);
  const rows = reports.filter(
    (row) => row.source === sourceFor(site) || row.source === "Outcomes · " + site,
  );
  const totals = summarize(rows, site, end, span);
  // Recompute uniques for each period. Summing daily uniques would count repeat visitors twice.
  const length = Math.max(7, span);
  const daily = Array.from({ length }, (_, i) => {
    const day = dayBefore(end, length - i - 1);
    return { day, values: summarize(rows, site, day, 1) };
  });
  // The counter retains 32 days. A second 28-day period would overlap reused slots.
  const prior =
    !live && span * 2 <= 32 && totals.observed === span
      ? summarize(rows, site, dayBefore(end, span), span)
      : null;
  const visitorCoverage =
    prior?.observed === span &&
    Array.from(
      { length: span * 2 },
      (_, i) => summarize(rows, site, dayBefore(end, i), 1).visitors > 0,
    ).every(Boolean);
  return {
    visitorCoverage,
    start: dayBefore(end, span - 1),
    end,
    span,
    live,
    totals,
    daily,
    prior: prior?.observed === span ? prior : null,
  };
}
export type TrafficDetail = ReturnType<typeof trafficDetail>;

export function change(detail: TrafficDetail, field: Measure) {
  if (!detail.prior) return null;
  const current = reading(detail.totals, { field });
  const previous = reading(detail.prior, { field });
  if (current === null || previous === null) return null;
  if (field !== "views" && !detail.visitorCoverage) return null;
  return {
    previous,
    difference: current - previous,
    percent: previous ? ((current - previous) * 100) / previous : null,
  };
}

// Export only fixed dates and numeric fields. Blanks retain incomplete coverage.
export function trafficCsv(detail: TrafficDetail) {
  const fields = Object.keys(labels) as Measure[];
  return [
    "Date (ET),Unique visitors,Engaged 15s+,New visitors,Returning,Pageviews,Unidentified views,Newsletter clicks,Book clicks,Confirmed signups,Confirmed orders,Net revenue USD",
    ...detail.daily.map(({ day, values: v }) =>
      [
        day,
        ...fields.map((field) => reading(v, { field })),
        ...(v.observed ? [v.unknown, v.newsletter, v.books] : [null, null, null]),
        v.subs,
        v.orders,
        v.usd,
      ].join(","),
    ),
  ].join("\r\n");
}
