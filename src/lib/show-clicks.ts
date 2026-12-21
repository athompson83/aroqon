import { z } from "zod";
import { epoch, prefix, sourceFor } from "./human";
import type { reach } from "./reach";

export const showSite = "the-resuscitationist";
export const platforms = {
  spotify: "Spotify",
  youtube: "YouTube",
  "pocket-casts": "Pocket Casts",
  "amazon-music": "Amazon Music",
  tunein: "TuneIn",
  "apple-podcasts": "Apple Podcasts",
  audible: "Audible",
  iheartradio: "iHeartRadio",
  overcast: "Overcast",
  castro: "Castro",
  rss: "RSS feed",
} as const;
type Platform = keyof typeof platforms;
const ids = Object.keys(platforms) as Platform[];
export const showClick = z
  .object({
    v: z.literal(3),
    show: z.enum(["hotwash", "handoff"]),
    platform: z.enum(ids),
  })
  .strict();
type Event = z.infer<typeof showClick>;
export const clickKey = (show: Event["show"], platform: Platform) =>
  "podcast " + show + " " + platform;

export function clicksByShow(rows: z.infer<typeof reach>["reports"], end: string, days: number) {
  const counts = new Map<string, number>();
  // Match HQ's daily test exclusions without changing the original observations.
  const exclusions = new Map(
    rows
      .filter(
        (r) =>
          r.source === "Event exclusions" &&
          r.label.startsWith(r.day + "/") &&
          Number.isSafeInteger(r.value) &&
          r.value > 0,
      )
      .map((r) => [r.label, r.value]),
  );
  for (const r of rows) {
    const age = epoch(end) - epoch(r.day);
    if (age < 0 || age >= days || !Number.isSafeInteger(r.value) || r.value < 0) continue;
    if (r.source !== sourceFor(showSite) || !r.label.startsWith(prefix(r.day) + "podcast "))
      continue;
    const key = r.label.slice(prefix(r.day).length);
    const excluded = exclusions.get(r.day + "/" + showSite + "/" + key.replaceAll(" ", "/")) ?? 0;
    counts.set(key, (counts.get(key) ?? 0) + Math.max(0, r.value - excluded));
  }
  const series = ids
    .map((platform) => ({
      platform,
      name: platforms[platform],
      hotwash: counts.get(clickKey("hotwash", platform)) ?? 0,
      handoff: counts.get(clickKey("handoff", platform)) ?? 0,
    }))
    .filter(
      (r) =>
        ["spotify", "youtube", "pocket-casts", "amazon-music", "tunein", "rss"].includes(
          r.platform,
        ) ||
        r.hotwash ||
        r.handoff,
    );
  return {
    series,
    hotwash: series.reduce((n, r) => n + r.hotwash, 0),
    handoff: series.reduce((n, r) => n + r.handoff, 0),
  };
}
