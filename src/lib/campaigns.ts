import { z } from "zod";
const n = z.number().int().nonnegative();
const text = z.string();
const named = z.object({ name: text, hits: n });
export const campaignWindow = z.object({
  traffic: z.array(
    z.object({
      site: text,
      campaign: text,
      via: text,
      kind: text,
      current_period: z.boolean(),
      hits: n,
    }),
  ),
  promotions: z.array(
    z.object({
      campaign: text,
      issue: z.iso.date(),
      state: text,
      channel: text,
      variant: text.nullable(),
      updated: z.iso.date(),
    }),
  ),
  practice: z.array(named.extend({ kind: text })),
  placements: z.array(z.object({ name: text, views: n, clicks: n })),
  signups: z.array(named),
});
export type CampaignsData = z.infer<typeof campaignWindow>;
export type Measurement = { day: string; source: string; label: string; value: number };

export function groupTraffic(rows: CampaignsData["traffic"]) {
  const groups = new Map<
    string,
    {
      site: string;
      campaign: string;
      via: string;
      current: Record<string, number>;
      prior: Record<string, number>;
    }
  >();
  for (const row of rows) {
    const { site, campaign, via } = row;
    const id = [site, campaign, via].join("/");
    if (!groups.has(id)) groups.set(id, { site, campaign, via, current: {}, prior: {} });
    const metrics = groups.get(id)![row.current_period ? "current" : "prior"];
    metrics[row.kind] = (metrics[row.kind] ?? 0) + row.hits;
  }
  return Array.from(groups.values()).sort((a, b) => (b.current.view ?? 0) - (a.current.view ?? 0));
}

// Native metrics are cumulative snapshots. Never add successive readings for a post.
export function snapshots(rows: Measurement[]) {
  const latest = new Map<string, Measurement>();
  for (const r of rows) {
    if (!r.source.startsWith("Campaign · ")) continue;
    const id = r.source.startsWith("Campaign · Shorts · ") ? r.label.split(" · ")[0] : r.label;
    const key = r.source + "/" + id;
    if (!latest.has(key) || latest.get(key)!.day < r.day) latest.set(key, r);
  }
  const readings = [...latest.values()];
  const sources = [...new Set(readings.map((r) => r.source))];
  const reels = sources
    .filter((s) => s.startsWith("Campaign · Instagram · "))
    .map((s) => {
      const batch = readings
        .filter((r) => r.source === s)
        .sort((a, b) => b.day.localeCompare(a.day));
      const day = batch[0].day;
      const values = Object.fromEntries(
        batch.filter((r) => r.day === day).map((r) => [r.label.split(" · ").at(-1)!, r.value]),
      );
      return {
        id: s.split(" · ")[2],
        name: batch[0].label.split(" · ").slice(0, -1).join(" · "),
        day,
        values,
      };
    })
    .sort((a, b) => b.day.localeCompare(a.day) || (b.values.Views ?? 0) - (a.values.Views ?? 0));
  const shorts = sources
    .filter((s) => s.startsWith("Campaign · Shorts · "))
    .map((s) => {
      const batch = readings
        .filter((r) => r.source === s && r.label.endsWith(" · Views"))
        .sort((a, b) => b.value - a.value);
      const dates = batch.map((r) => r.day).sort();
      return {
        name: s.slice("Campaign · Shorts · ".length),
        batch,
        first: dates[0],
        last: dates.at(-1),
        views: batch.reduce((sum, r) => sum + r.value, 0),
      };
    })
    .filter((g) => g.batch.length);
  return { reels, shorts };
}
