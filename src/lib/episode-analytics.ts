import { z } from "zod";
import type { reach } from "./reach";
import { epoch, prefix, sourceFor } from "./human";
import { showSite } from "./show-clicks";

export const siteListen = z
  .object({
    v: z.literal(4),
    kind: z.literal("listen60"),
    show: z.literal("hotwash"),
    episode: z.string().regex(/^S[1-9]\d?E[1-9]\d{0,3}$/),
  })
  .strict();
const metrics = [
  "Plays",
  "Starts",
  "Listeners",
  "Audience size",
  "Unique listeners",
  "Engaged listeners",
  "Streams",
  "Downloads",
  "RSS downloads",
  "Views",
  "Watch hours",
  "Engaged viewers",
  "Listens",
  "Listening hours",
  "Average consumption",
];
const periods = [
  "Lifetime",
  "7 days",
  "28 days",
  "30 days",
  "90 days",
  "All time",
  "60 days",
  "14 days",
];
type Report = z.infer<typeof reach>["reports"][number];
type Reading = { platform: string; period: string; day: string; values: Map<string, number> };
const appleStates = new Map([
  [1, "Show claim required"],
  [2, "Ownership verification pending"],
  [3, "Connected · Below Apple’s reporting threshold"],
  [4, "Connected · Episode data available"],
  [5, "Sign-in needed to refresh"],
  [6, "Connected · Awaiting episode data"],
]);
export function appleStatus(rows: Report[], name: string, today: string) {
  const status = rows
    .filter(
      (r) =>
        r.source === "Episode · " + name + " · Apple Podcasts" &&
        r.label === "Access" &&
        r.day <= today &&
        appleStates.has(r.value),
    )
    .sort((a, b) => b.day.localeCompare(a.day))[0];
  if (!status) return null;
  return {
    day: status.day,
    text: appleStates.get(status.value),
    stale: epoch(today) - epoch(status.day) > 2,
  };
}

export function episodeReport(rows: Report[], today: string, end: string, span: number) {
  const episodes = new Map<
    string,
    {
      name: string;
      code: string;
      title: string;
      season: number;
      number: number;
      readings: Map<string, Reading>;
      published: string;
      titleDay: string;
      listens: number;
    }
  >();
  for (const r of rows) {
    const match = /^Episode · (Hotwash|Handoff) · (S([1-9]\d?)E([1-9]\d{0,3}))$/.exec(r.source);
    if (!match || r.day > today || r.value < 0 || !Number.isFinite(r.value)) continue;
    const [, name, code, season, num] = match;
    if (!episodes.has(r.source))
      episodes.set(r.source, {
        name,
        code,
        season: Number(season),
        number: Number(num),
        title: "",
        titleDay: "",
        published: "",
        readings: new Map(),
        listens: 0,
      });
    const ep = episodes.get(r.source)!;
    if (r.label.startsWith("Title | ")) {
      const published = z.iso
        .date()
        .safeParse(String(r.value).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3"));
      if (published.success && published.data <= r.day && r.day >= ep.titleDay) {
        ep.title = r.label.slice(8).trim();
        ep.published = published.data;
        ep.titleDay = r.day;
      }
      continue;
    }
    const fields = r.label.split(" | ");
    const [platform, metric, period] = fields;
    if (
      fields.length !== 3 ||
      !platform ||
      !metrics.includes(metric) ||
      !periods.includes(period) ||
      (!metric.endsWith("hours") &&
        metric !== "Average consumption" &&
        !Number.isSafeInteger(r.value))
    )
      continue;
    // Keep different windows and update dates on their own rows.
    // Apple RSS requests are attributed by the host. Keep them separate from Connect.
    const source =
      platform === "Apple Podcasts" && metric === "RSS downloads"
        ? "Apple Podcasts (via beehiiv)"
        : platform;
    const key = [source, period, r.day].join("|");
    const reading = ep.readings.get(key) ?? {
      platform: source,
      period,
      day: r.day,
      values: new Map<string, number>(),
    };
    reading.values.set(metric, r.value);
    ep.readings.set(key, reading);
  }
  for (const row of rows) {
    const age = epoch(end) - epoch(row.day);
    if (
      row.source !== sourceFor(showSite) ||
      age < 0 ||
      age >= span ||
      !Number.isSafeInteger(row.value) ||
      row.value < 0
    )
      continue;
    const key = prefix(row.day) + "listen60 hotwash ";
    if (!row.label.startsWith(key)) continue;
    const ep = episodes.get("Episode · Hotwash · " + row.label.slice(key.length));
    if (ep && row.day >= ep.published) ep.listens += row.value;
  }
  return [...episodes.values()]
    .filter((ep) => ep.title)
    .sort((a, b) => b.season - a.season || b.number - a.number);
}
