import { z } from "zod";
import { IngestPayload } from "./ingest-schema";
import type { Metric } from "./hq-types";
export const ytSource = "youtube";
export const channel = "https://studio.youtube.com/channel/UCK2FCp5d-opH9w0W5Y4oOlA/analytics";
const count = z.number().int().min(0).max(1e11);
const money = z.number().finite().min(-1e8).max(1e8);
const percent = z.number().min(0).max(100);
export const reviewSchema = z
  .strictObject({
    end: z.iso.date(),
    views: count,
    hours: z.number().min(0).max(1e10),
    net: z.number().int().min(-1e8).max(1e8),
    revenue: money,
    watch: money.optional(),
    education: money.optional(),
    shorts: money.optional(),
    ctr: percent.optional(),
    stayed: percent.optional(),
    regular: percent.optional(),
    visits: count.optional(),
    registrations: count.optional(),
    sales: count.optional(),
    siteUsd: money.optional(),
    notes: z.string().trim().min(8).max(3000),
  })
  .refine((v) => v.end < new Date().toISOString().slice(0, 10), "Use a completed reporting period");
export type Review = z.infer<typeof reviewSchema>;
export const labels = {
  views: "Views",
  hours: "Watch hours",
  net: "Net subscribers",
  revenue: "Estimated revenue",
  watch: "Watch page ads",
  education: "Player for Education",
  shorts: "Shorts feed ads",
  ctr: "Video thumbnail CTR",
  stayed: "Stayed on Shorts",
  regular: "Regular viewers",
  visits: "Attributed visits",
  registrations: "Registrations",
  sales: "Verified orders",
  siteUsd: "Site sales",
} as const;
export type Field = keyof typeof labels;
export const keys = Object.keys(labels) as Field[];
export const unit = (k: Field) =>
  ["watch", "education", "shorts", "revenue", "siteUsd"].includes(k)
    ? "usd"
    : ["ctr", "stayed", "regular"].includes(k)
      ? "pct"
      : "count";
export function display(k: Field, x?: number) {
  if (x === undefined) return "—";
  const u = unit(k);
  return u === "usd"
    ? x.toLocaleString("en-US", { style: "currency", currency: "USD" })
    : u === "pct"
      ? x.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%"
      : x.toLocaleString("en-US");
}
export function windows(metrics: Metric[]) {
  const weeks = new Map<string, Partial<Record<Field, number>>>();
  for (const m of metrics.filter((m) => m.source === ytSource).sort((a, b) => a.id - b.id)) {
    const field = keys.find((k) => m.metric === "youtube." + k.toLowerCase() + "_28d");
    if (!field) continue;
    const date = m.as_of.slice(0, 10);
    const row = weeks.get(date) ?? {};
    row[field] = m.value * (unit(field) === "pct" ? 100 : 1);
    weeks.set(date, row);
  }
  return [...weeks].sort(([a], [b]) => b.localeCompare(a)).map(([end, row]) => ({ end, ...row }));
}
export function asReport(r: Review) {
  const metrics = keys.flatMap((k) =>
    r[k] === undefined
      ? []
      : [
          {
            metric: "youtube." + k.toLowerCase() + "_28d",
            unit: unit(k),
            value: r[k]! / (unit(k) === "pct" ? 100 : 1),
            as_of: r.end + "T12:00:00Z",
          },
        ],
  );
  const body = [
    "## The Resuscitationist",
    "28 days ending " + r.end + " · [Open Studio](" + channel + ")",
    "",
    "| Measure | Result |",
    "|---|---:|",
    ...keys
      .filter((k) => r[k] !== undefined)
      .map((k) => "| " + labels[k] + " | " + display(k, r[k]) + " |"),
    "",
    "## Review",
    r.notes,
    "",
    "[Channel dashboard](https://hq.aroqon.com/youtube)",
  ].join("\n");
  return IngestPayload.parse({
    source: ytSource,
    complete: false,
    metrics,
    reports: [
      {
        kind: "weekly",
        headline:
          "YouTube · " +
          r.end +
          " · " +
          display("views", r.views) +
          " views · " +
          display("revenue", r.revenue) +
          " estimated",
        body_md: body,
      },
    ],
  });
}
