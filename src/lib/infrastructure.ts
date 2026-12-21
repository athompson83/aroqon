import type { z } from "zod";
import type { reach } from "./reach";

type Reach = z.infer<typeof reach>;
export type Project = Reach["web"][number];
export type Activity = Reach["events"];

// Only portfolio-wide daily counts are available. Preserve missing dates as gaps.
export function daysBefore(today: string, length: number, trend: Reach["trend"]) {
  const byDay = new Map(trend.map((r) => [r.day, r]));
  return Array.from({ length }, (_, i) => {
    const day = new Date(Date.parse(today) - (length - i) * 86400000).toISOString().slice(0, 10);
    return { day, reading: byDay.get(day) };
  });
}

export function rankedProjects(
  projects: Project[],
  query: string,
  key: keyof Project,
  ascending: boolean,
) {
  const needle = query.trim().toLowerCase().replace(/[ -]/g, "");
  return projects
    .filter((p) => p.site.replaceAll("-", "").includes(needle))
    .sort((a, b) => {
      const av = a[key],
        bv = b[key];
      const order =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv), "en-US");
      return (ascending ? order : -order) || a.site.localeCompare(b.site, "en-US");
    });
}

export function bySource(events: Activity) {
  const grouped = new Map<string, { site: string; channel: string; hits: Map<string, number> }>();
  for (const { site, channel, kind, hits } of events) {
    const key = site + "/" + channel;
    const row = grouped.get(key) ?? { site, channel, hits: new Map<string, number>() };
    row.hits.set(kind, (row.hits.get(kind) ?? 0) + hits);
    grouped.set(key, row);
  }
  return [...grouped.values()].sort(
    (a, b) =>
      a.site.localeCompare(b.site, "en-US") ||
      (b.hits.get("view") ?? 0) - (a.hits.get("view") ?? 0) ||
      a.channel.localeCompare(b.channel, "en-US"),
  );
}
