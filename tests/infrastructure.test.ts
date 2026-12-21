import { expect, it } from "vitest";
import { bySource, daysBefore, rankedProjects } from "../src/lib/infrastructure";

it("keeps missing complete days separate from reported zero and excludes today", () => {
  const days = daysBefore("2026-03-10", 3, [
    { day: "2026-03-09", home: 0, requests: 0 },
    { day: "2026-03-07", home: 5, requests: 115 },
    { day: "2026-03-10", home: 8, requests: 99 },
  ]);
  expect(days.map((d) => [d.day, d.reading?.requests])).toEqual([
    ["2026-03-07", 115],
    ["2026-03-08", undefined],
    ["2026-03-09", 0],
  ]);
});

it("matches display name spacing and sorts counts numerically without changing source order", () => {
  const counts = {
    home: 0,
    google: 0,
    bing: 0,
    openai: 0,
    perplexity: 0,
    days: 1,
    latest: "2026-01-01",
  };
  const data = [
    { ...counts, site: "test-a", requests: 9 },
    { ...counts, site: "test-b", requests: 110 },
  ];
  expect(rankedProjects(data, " TEST B ", "site", true)).toEqual([data[1]]);
  expect(rankedProjects(data, "", "requests", false).map((p) => p.requests)).toEqual([110, 9]);
  expect(data[0].requests).toBe(9);
});

it("does not combine sources across sites or treat signup clicks as pageviews", () => {
  const rows = bySource([
    { site: "site-a", channel: "social", kind: "view", hits: 3 },
    { site: "site-a", channel: "social", kind: "signup", hits: 1 },
    { site: "site-b", channel: "social", kind: "view", hits: 100 },
    { site: "site-a", channel: "direct", kind: "view", hits: 9 },
  ]);
  expect(rows.map((r) => [r.site, r.channel, r.hits.get("view"), r.hits.get("signup")])).toEqual([
    ["site-a", "direct", 9, undefined],
    ["site-a", "social", 3, 1],
    ["site-b", "social", 100, undefined],
  ]);
});
