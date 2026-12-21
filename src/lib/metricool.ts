import type { z } from "zod";
import type { reach } from "./reach";

export type Reading = z.infer<typeof reach>["reports"][number];
const divider = " · ";
const account = "Account totals";
const highlights = new Map([
  ["Instagram", ["Followers", "Views"]],
  ["YouTube", ["Video Views", "Revenue"]],
  ["TikTok", ["Views", "Followers", "Videos"]],
  ["Facebook", ["Feed Posts Impressions", "Feed Posts Clicks"]],
  ["Website", ["Visits", "Visitors", "Page Views"]],
  ["Brand", []],
]);

// The RPC returns the latest reading for each source and label. Two metrics
// on one post can therefore have different dates. Never sum snapshots.
export function platforms(rows: Reading[]) {
  const channels = new Map<string, Map<string, Reading[]>>();
  for (const row of rows) {
    const [provider, channel, ...rest] = row.source.split(divider);
    if (provider !== "Metricool" || !channel) continue;
    const groups = channels.get(channel) ?? new Map<string, Reading[]>();
    const group = rest.join(divider) || account;
    const entries = groups.get(group) ?? [];
    entries.push(row);
    groups.set(group, entries);
    channels.set(channel, groups);
  }
  const order = [...new Set([...highlights.keys(), ...channels.keys()])];
  return order
    .filter((name) => channels.has(name))
    .map((name) => {
      const groups = channels.get(name)!;
      const totals = groups.get(account) ?? [];
      const youtube = name === "YouTube";
      const readings = youtube ? (groups.get("Performance") ?? []) : totals;
      const views = readings.find((r) => r.label === "Video Views");
      const videos = totals.find((r) => r.label === "Videos");
      const lag =
        youtube && (!views || (videos && views.day < videos.day))
          ? "2–3"
          : name === "TikTok" && totals.every((r) => r.value === 0)
            ? "1–2"
            : null;
      const headline =
        name === "TikTok" && lag
          ? undefined
          : highlights
              .get(name)
              ?.map((label) => readings.find((r) => r.label === label))
              .find(Boolean);
      const categories = [...groups.keys()].sort((a, b) => a.localeCompare(b, "en"));
      const initial =
        youtube && groups.has("Performance")
          ? "Performance"
          : groups.has("Posts")
            ? "Posts"
            : categories[0];
      return { name, groups, categories, initial, headline, lag };
    });
}

const groupedTypes = new Set(["Posts", "Stories", "Hashtags", "Competitors"]);
const priorities = [
  "Views",
  "Video Views",
  "Reach organic",
  "Impressions",
  "Impressions total",
  "Post Impressions",
  "Post Clicks",
  "Total Views",
  "Likes",
];
export function breakdown(category: string, rows: Reading[]) {
  const byItem = new Map<string, Map<string, Reading>>();
  const metrics = new Set<string>();
  const grouped = groupedTypes.has(category) && rows.every((r) => r.label.includes(divider));
  for (const row of rows) {
    const split = row.label.lastIndexOf(divider);
    const name = grouped ? row.label.slice(0, split) : row.label;
    const metric = grouped ? row.label.slice(split + divider.length) : "Value";
    const values = byItem.get(name) ?? new Map<string, Reading>();
    values.set(metric, row);
    byItem.set(name, values);
    metrics.add(metric);
  }
  const options = [...metrics].sort((a, b) => a.localeCompare(b, "en"));
  const initial = priorities.find((k) => metrics.has(k)) ?? options[0];
  const comparable =
    grouped ||
    [
      "City share",
      "Country share",
      "Age and gender",
      "Countries",
      "Regions",
      "Sources",
      "Page views",
    ].includes(category);
  return { category, grouped, comparable, options, initial, byItem };
}

const countries = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
export function displayName(category: string, name: string) {
  if (category === "Country share" && /^[A-Za-z]{2}$/.test(name)) {
    const country = countries.of(name.toUpperCase());
    if (country) return country + " (" + name.toUpperCase() + ")";
  }
  return name;
}
export function ranked(
  data: ReturnType<typeof breakdown>,
  metric: string,
  query: string,
  sort: string,
) {
  const term = query.trim().toLowerCase();
  return [...data.byItem]
    .filter(([name]) => displayName(data.category, name).toLowerCase().includes(term))
    .map(([name, values]) => ({ name, values, reading: values.get(metric) }))
    .sort((a, b) => {
      const alpha = displayName(data.category, a.name).localeCompare(
        displayName(data.category, b.name),
        "en",
      );
      if (sort === "name") return alpha;
      if (!a.reading || !b.reading) return Number(!!b.reading) - Number(!!a.reading) || alpha;
      if (sort === "recent") return b.reading.day.localeCompare(a.reading.day) || alpha;
      return (a.reading.value - b.reading.value) * (sort === "low" ? 1 : -1) || alpha;
    });
}

export function readingValue(row: Reading) {
  if (/ · (City|Country) share$/.test(row.source))
    return row.value > 0 && row.value < 0.0001
      ? "<0.01%"
      : row.value.toLocaleString("en-US", { style: "percent", maximumFractionDigits: 2 });
  if (row.value !== 0 && Math.abs(row.value) < 0.01)
    return row.value.toLocaleString("en-US", { maximumSignificantDigits: 3 });
  return row.value.toLocaleString("en-US", {
    maximumFractionDigits: row.label === "Revenue" ? 3 : 2,
  });
}
