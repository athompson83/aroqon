import { it, expect } from "vitest";
import { episodeReport, siteListen } from "../src/lib/episode-analytics";
import { sourceFor, prefix } from "../src/lib/human";
const day = "2026-12-20";
const row = (label: string, value: number, show = "Hotwash", code = "S1E1") => ({
  day,
  source: "Episode · " + show + " · " + code,
  label,
  value,
});
it("isolates native plays, RSS attribution, views and absent readings for both series", () => {
  const rows = [
    row("Title | Airway", 20261219),
    row("Title | Grab the Count", 20261220, "Handoff"),
    row("Title | Unreleased", 20261226, "Hotwash", "S1E2"),
    row("Spotify | Plays | Lifetime", 0),
    row("beehiiv | Downloads | Lifetime", 2),
    row("Chrome | RSS downloads | Lifetime", 2),
    row("YouTube | Views | Lifetime", 130),
    row("YouTube | Views | Lifetime", 3, "Handoff"),
    row("Spotify | Clicks | Lifetime", 99),
    row("Amazon Music | Plays | 7 days", -2),
  ];
  const result = episodeReport(rows, day, day, 1);
  expect(result).toHaveLength(2);
  expect(result[0].readings.size).toBe(4);
  expect(result[0].readings.get("Spotify|Lifetime|" + day)?.values.get("Plays")).toBe(0);
  expect(result[1].readings.get("YouTube|Lifetime|" + day)?.values.get("Views")).toBe(3);
});
it("separates the website period and episode number from cumulative reports", () => {
  const source = sourceFor("the-resuscitationist");
  const rows = [
    row("Title | Test", 20261219),
    ...["S1E1", "S1E2"].map((code) => ({
      day,
      source,
      label: prefix(day) + "listen60 hotwash " + code,
      value: 1,
    })),
  ];
  expect(episodeReport(rows, day, day, 1)[0].listens).toBe(1);
  expect(episodeReport(rows, day, "2026-12-19", 1)[0].listens).toBe(0);
});
it("only accepts the fixed listening payload", () => {
  const event = { v: 4, kind: "listen60", show: "hotwash", episode: "S1E1" };
  expect(siteListen.safeParse(event).success).toBe(true);
  for (const other of [{ episode: "0" }, { kind: "view" }, { show: "other" }, { url: "private" }])
    expect(siteListen.safeParse({ ...event, ...other }).success).toBe(false);
});
