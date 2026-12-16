import { it, expect } from "vitest";
import {
  parseCsv,
  csvHeader,
  totals,
  channels,
  workspace,
  initial,
  link,
  audit,
} from "../src/lib/affiliates";
it("issues only registered links and validates all catalog mappings", () => {
  expect(Object.keys(channels)).toHaveLength(16);
  for (const p of workspace.parse(initial).products)
    for (const id of p.tags)
      expect(audit(link(p.asin, id), id, initial.products)).toMatch(/^Matches/);
  expect(() => link("B0HTDCRG5L", "onamzadamth04-20")).toThrow();
});
it("rejects stale or misleading URLs", () => {
  const t = "resusbooks-20",
    url = link("B0HRSC53RD", t);
  for (const s of [
    url.replace(".com", ".com.example.org"),
    url.split("?")[0],
    url + "&tag=" + t,
    url.replace(t, "resusgear-20"),
    "invalid",
  ])
    expect(audit(s, t, initial.products)).not.toMatch(/^Matches/);
});
it("handles returns, zero clicks and rejects duplicates", () => {
  const row = "2026-12,resusbooks-20,0,0,1,-1.25";
  const csv = csvHeader + "\n" + row;
  expect(totals(parseCsv(csv))).toMatchObject({ cents: -125, epc: null, conversion: null });
  expect(() => parseCsv(csv + "\n" + row)).toThrow();
  expect(() => parseCsv(csv.replace("2026-12", "2026-13"))).toThrow();
  expect(() => parseCsv(csv.replace("resusbooks", "invalid"))).toThrow();
});

import { drafts, pilotVideos } from "../src/lib/affiliates";
it("associates all draft copy with an issued ID and preserves the five distinct pilot videos", () => {
  expect(drafts.every(([id]) => Object.hasOwn(channels, id))).toBe(true);
  expect(new Set(pilotVideos.map(([, v]) => v)).size).toBe(5);
});
