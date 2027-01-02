import { expect, it } from "vitest";
import { prefix, sourceFor } from "@/lib/human";
import { checksFor, emailIssues, referrals, snapshot } from "@/lib/newsletters";
import { refreshInterval } from "@/lib/refresh-policy";

const day = "2027-01-02";
it("isolates issued emails, excludes stale values and preserves zero", () => {
  const source = "Newsletter 2027-01-01";
  const row = { day, source, label: "Unique verified clicks", value: 0 };
  const issues = emailIssues([
    row,
    { ...row, source: "Newsletter 2026-12-28" },
    { ...row, label: "Delivered", day: "2027-01-01", value: 5 },
    { ...row, source: "Newsletter 2026-02-31" },
    { ...row, source: "Newsletter sources" },
  ]);
  expect(issues.map((x) => x.date)).toEqual(["2027-01-01", "2026-12-28"]);
  expect(issues[0].values.get(row.label)).toBe(0);
  expect(issues[0].values.has("Delivered")).toBe(false);
  expect(snapshot([]).values.size).toBe(0);
  expect(refreshInterval("/newsletters")).toBe(120000);
});
it("excludes private tests and separates queued broadcasts from verified delivery", () => {
  const rows = [
    "The 239 · 2027-01-02 15:00 UTC · QA issue 12 preview accepted 2 eligible",
    "The AI Signal · 2027-01-02 15:00 UTC · Manual issue 72 empty list 0 eligible",
    "The 239 · 2027-01-01 15:00 UTC · Scheduled issue 12 broadcast queued 8 eligible",
    "The 239 · 2026-12-31 15:00 UTC · Scheduled issue unknown review archive format",
  ];
  expect(checksFor(rows, "The 239").map((c) => [c.status, c.eligible])).toEqual([
    ["Broadcast queued", "8"],
    ["Review required", undefined],
  ]);
  expect(checksFor(rows, "The AI Signal")[0].eligible).toBe("0");
});
it("limits referral counters to the selected publication and 28 Eastern days without QA", () => {
  const site = "the-239";
  const row = (d: string, event = "visit.direct", s = site) => ({
    day: d,
    source: sourceFor(s),
    label: prefix(d) + event,
    value: 2,
  });
  const totals = referrals(
    [
      row(day),
      row(day, "visit.qa"),
      row(day, "synthetic.qa"),
      row("2026-12-06", "visit.friend"),
      row("2026-12-05"),
      row("2027-01-03"),
      row(day, "signup_click.search"),
      row(day, "share_click.social", "the-ai-signal"),
    ],
    site,
    day,
  );
  expect([...totals]).toEqual([
    ["visit", 4],
    ["signup_click", 2],
  ]);
});
