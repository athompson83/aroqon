import { expect, it } from "vitest";
import { breakdown, platforms, ranked, readingValue } from "../src/lib/metricool";
function row(group: string, label: string, value: number, day = "2026-05-04") {
  return { source: "Metricool · " + group, label, value, day };
}
it("uses confirmed YouTube views even when provisional totals are newer", () => {
  const [yt, tiktok] = platforms([
    row("YouTube", "Videos", 20),
    row("YouTube", "Video Views", 0),
    row("YouTube · Performance", "Video Views", 80, "2026-05-03"),
    row("TikTok", "Followers", 0),
  ]);
  expect(yt.headline).toMatchObject({ value: 80, day: "2026-05-03" });
  expect(yt.lag).toBe("2–3");
  expect(tiktok.headline).toBeUndefined();
  expect(tiktok.lag).toBe("1–2");
});
it("retains every post, metric and date without counting missing values as zero", () => {
  const data = breakdown("Posts", [
    row("TikTok · Posts", "101 · Likes", 4, "2026-05-02"),
    row("TikTok · Posts", "101 · Views", 80),
    row("TikTok · Posts", "102 · Views", 0),
    row("TikTok · Posts", "103 · Likes", 3),
  ]);
  expect(data.initial).toBe("Views");
  expect(ranked(data, "Views", "", "low").map((item) => item.reading?.value)).toEqual([
    0,
    80,
    undefined,
  ]);
  const [result] = ranked(data, "Views", " 101 ", "high");
  expect(result.values.get("Likes")?.day).toBe("2026-05-02");
  expect(ranked(data, "Likes", "", "recent")[0].name).toBe("103");
});
it("keeps demographic counts separate from geographic shares and searches without case sensitivity", () => {
  const [channel] = platforms([
    row("Instagram · Age and gender", "25-34 · M", 1),
    row("Instagram · Country share", "us", 0.0436),
    row("Instagram · Hashtags", "#Demo · Views", 10),
  ]);
  const data = (key: string) => breakdown(key, channel.groups.get(key)!);
  expect(data("Age and gender").grouped).toBe(false);
  expect(readingValue(channel.groups.get("Country share")![0])).toBe("4.36%");
  expect(ranked(data("Hashtags"), "Views", "DEMO", "name")[0].name).toBe("#Demo");
});
it("falls back to the original labels if a post format changes", () => {
  const rows = [row("Brand · Posts", "Custom label", 5), row("Brand · Posts", "New · Views", 6)];
  const result = breakdown("Posts", rows);
  expect([...result.byItem.keys()]).toEqual(rows.map((r) => r.label));
});

it("matches country names and rounds displayed shares without changing sort precision", () => {
  const rows = [
    row("Facebook · Country share", "US", 0.53279999),
    row("Facebook · Country share", "CA", 0.000001),
  ];
  const data = breakdown("Country share", rows);
  expect(ranked(data, "Value", "United States", "high")[0]?.name).toBe("US");
  expect(readingValue(rows[0])).toBe("53.28%");
  expect(readingValue(rows[1])).toBe("<0.01%");
});
