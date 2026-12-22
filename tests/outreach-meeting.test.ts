import { expect, it } from "vitest";
import { bulkEdit, canReserve, edit, prospect, transition, type Prospect } from "@/lib/outreach";

const ref = { id: "demo", revision: 2 };
const row: Prospect = {
  ...ref,
  company: "Demo",
  name: "Team",
  email: "",
  topic: "Calendar",
  amount: null,
  stage: "contacted",
  note: "Keep",
  review: "2027-01-04",
  due: "2027-01-10",
  events: [{ id: "a", kind: "pitch", channel: "gmail", body: "Demo", at: "2026-12-20T14:00:00Z" }],
};
const change = { ...ref, mode: "edit", stage: "contacted", note: row.note, due: row.due } as const;
const meeting = { date: "2027-01-05", start: "09:30", end: "10:00" };

it("stores a meeting separately from stage, personal reminder and automated outreach", () => {
  expect(prospect.parse(row)).toEqual(row);
  const saved = transition(row, edit.parse({ ...change, meeting }))!;
  expect(saved).toEqual({ ...row, meeting });
  expect(canReserve(saved, meeting.date)).toBe(false);
  expect(canReserve(saved, row.due!)).toBe(true);
  const startOnly = { date: "2027-01-06", start: "00:00" };
  expect(transition(saved, { ...change, meeting: startOnly })).toEqual({
    ...row,
    meeting: startOnly,
  });
  expect(transition(saved, { ...change, meeting: null })).toEqual({ ...row, meeting: null });
  expect(transition(saved, { ...change, meeting: null, revision: 1 })).toBeNull();
});

it("keeps a meeting on unrelated edits, replies and stage changes without inventing a date", () => {
  const saved = { ...row, meeting };
  expect(transition(row, { ...change, stage: "meeting" })?.meeting).toBeUndefined();
  expect(transition(saved, edit.parse({ ...change, review: null }))?.meeting).toEqual(meeting);
  expect(transition(saved, { ...change, stage: "closed" })).toMatchObject({
    meeting,
    review: null,
    due: null,
  });
  const reply = { ...row.events[0], id: "b", at: "2026-12-21T14:00:00Z", kind: "reply" } as const;
  expect(
    transition(saved, { ...ref, mode: "log", event: reply }, new Date(reply.at)),
  ).toMatchObject({
    meeting,
    review: row.review,
    due: null,
    stage: "replied",
  });
  expect(bulkEdit.safeParse({ rows: [ref], changes: { meeting } }).success).toBe(false);
});

it("validates a local date, minute-precision times and a later optional end at both boundaries", () => {
  for (const input of [
    { date: meeting.date },
    { ...meeting, date: "2027-02-29" },
    { ...meeting, start: "9:30" },
    { ...meeting, start: "09:30:00" },
    { ...meeting, start: "09:30Z" },
    { ...meeting, end: "24:00" },
    { ...meeting, end: "12:60" },
    { ...meeting, end: "09:30" },
    { ...meeting, end: "09:29" },
    { ...meeting, invite: true },
  ]) {
    expect(edit.safeParse({ ...change, meeting: input }).success).toBe(false);
    expect(prospect.safeParse({ ...row, meeting: input }).success).toBe(false);
  }
});
