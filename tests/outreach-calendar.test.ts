import { expect, it } from "vitest";
import type { Prospect } from "@/lib/outreach";
import { calendarItems, monthDays, moveDay, moveMonth } from "@/lib/outreach-calendar";

const day = "2027-01-07";
const meeting = { date: day, start: "14:00", end: "14:20" };
function lead(id: string, patch: Partial<Prospect> = {}): Prospect {
  return {
    id,
    company: id,
    name: "Team",
    email: "",
    topic: "Exercise",
    note: "",
    amount: null,
    stage: "contacted",
    due: null,
    revision: 1,
    events: [{ id, channel: "gmail", at: "2026-12-20T12:00:00Z", kind: "pitch", body: "Pitch" }],
    ...patch,
  };
}

it("keeps a meeting, reminder and follow-up distinct even on the same date", () => {
  const row = lead("example", { stage: "proposal", meeting, review: day, due: day });
  expect(calendarItems([row])).toEqual([
    { row, kind: "meeting", day },
    { row, kind: "review", day },
    { row, kind: "automatic", day },
  ]);
});

it("uses explicit dates, including preparation on the day before a meeting", () => {
  const row = lead("scheduled", { stage: "negotiating", meeting, review: "2027-01-06" });
  expect(
    calendarItems([
      lead("legacy"),
      lead("missing-date", { stage: "meeting", note: day }),
      lead("cleared", { meeting: null, review: null }),
      lead("opted-out", { stage: "opted_out", meeting }),
      lead("paused", { stage: "paused", due: day }),
      row,
    ]),
  ).toEqual([
    { row, kind: "review", day: "2027-01-06" },
    { row, kind: "meeting", day },
  ]);
});

it("orders by date, kind, meeting time and company without reordering the source", () => {
  const rows = [
    lead("z", { meeting: { date: day, start: "08:45" }, review: day }),
    lead("a", { meeting, review: day, due: "2026-12-31" }),
    lead("b", { meeting, due: day }),
    lead("c", { meeting: { date: "2027-01-08", start: "07:00" } }),
  ];
  expect(calendarItems(rows).map((item) => [item.row.id, item.kind])).toEqual([
    ["a", "automatic"],
    ["z", "meeting"],
    ["a", "meeting"],
    ["b", "meeting"],
    ["a", "review"],
    ["z", "review"],
    ["b", "automatic"],
    ["c", "meeting"],
  ]);
  expect(rows.map((row) => row.id)).toEqual(["z", "a", "b", "c"]);
});

it("keeps every prospect accessible on a high-volume follow-up day", () => {
  const rows = Array.from({ length: 100 }, (_, i) => lead("example-" + i, { due: day }));
  const items = calendarItems(rows);
  expect(items).toHaveLength(100);
  expect(new Set(items.map((item) => item.row.id)).size).toBe(100);
  expect(items.every((item) => item.day === day && item.kind === "automatic")).toBe(true);
});

it.each([
  ["2026-12-31", 1, "2027-01-01"],
  ["2027-01-01", -1, "2026-12-31"],
  ["2027-03-13", 2, "2027-03-15"],
  ["2027-11-08", -2, "2027-11-06"],
  ["2028-03-01", -1, "2028-02-29"],
] as const)("moves from %s by %i calendar days", (from, amount, expected) => {
  expect(moveDay(from, amount)).toBe(expected);
});

it.each([
  ["2026-12-21", 1, "2027-01-21"],
  ["2027-01-31", 1, "2027-02-28"],
  ["2028-03-31", -1, "2028-02-29"],
  ["2028-02-29", 12, "2029-02-28"],
  ["2027-01-07", -13, "2025-12-07"],
] as const)(
  "moves from %s by %i months and clamps to the last valid day",
  (from, amount, expected) => {
    expect(moveMonth(from, amount)).toBe(expected);
  },
);

it.each([
  ["2026-12-21", 35, "2026-11-29", "2027-01-02"],
  ["2027-01-01", 42, "2026-12-27", "2027-02-06"],
  ["2026-02-28", 35, "2026-02-01", "2026-03-07"],
  ["2028-02-29", 35, "2028-01-30", "2028-03-04"],
] as const)("builds complete Sunday-to-Saturday weeks around %s", (date, length, first, last) => {
  const days = monthDays(date);
  expect(days).toHaveLength(length);
  expect(days[0]).toBe(first);
  expect(days.at(-1)).toBe(last);
  expect(days).toContain(date);
  expect(days.every((item, index) => item === moveDay(first, index))).toBe(true);
});
