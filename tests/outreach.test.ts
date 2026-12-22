import { it, expect } from "vitest";
import {
  canReserve,
  transition,
  seed,
  activity,
  prospect,
  eligible,
  type Prospect,
} from "@/lib/outreach";

const pitch = {
  id: "1",
  channel: "linkedin",
  kind: "pitch",
  at: "2026-12-21T21:00:00Z",
  body: "Example pitch",
} as const;
const base: Prospect = {
  id: "example",
  company: "Example",
  name: "Team",
  email: "",
  amount: null,
  topic: "Exercise",
  note: "",
  stage: "contacted",
  due: "2026-12-29",
  revision: 1,
  events: [pitch],
};
const key = { id: "example", revision: 1 };
const date = new Date("2026-12-29T15:00:00Z");
const claim = { ...key, mode: "reserve" } as const;
const touched = { ...pitch, at: date.toISOString(), id: "msg2", kind: "followup" } as const;
const reserved = transition(base, claim, date)!;
it("reserves once using Eastern dates and a current revision", () => {
  expect(transition(base, claim, new Date("2026-12-29T03:00Z"))).toBeNull();
  expect(transition(base, { ...claim, revision: 2 }, date)).toBeNull();
  expect(reserved.stage).toBe("sending");
  expect(transition(reserved, claim, date)).toBeNull();
  expect(
    transition(
      reserved,
      { ...key, mode: "edit", stage: "contacted", due: base.due, note: "" },
      date,
    ),
  ).toBeNull();
});
it("never follows up on the wrong channel or an unverified, stale, or duplicate send", () => {
  const change = { ...key, mode: "log", event: touched } as const;
  expect(transition(base, change, date)).toBeNull();
  for (const patch of [{ channel: "gmail" as const }, { id: "1" }, { at: pitch.at }]) {
    expect(transition(reserved, { ...change, event: { ...touched, ...patch } }, date)).toBeNull();
  }
});
it("spaces two touches, then closes without another send", () => {
  const first = transition(reserved, { ...key, mode: "log", event: touched }, date)!;
  expect(first.due).toBe("2027-01-07");
  expect(canReserve(first, "2027-01-06")).toBe(false);
  const later = new Date("2027-01-07T15:00:00Z");
  const second = transition(
    transition(first, claim, later)!,
    { ...key, mode: "log", event: { ...touched, id: "3", at: later.toISOString() } },
    later,
  )!;
  expect(second.stage).toBe("closed");
  expect(eligible(second)).toBe(false);
  expect(second.due).toBeNull();
});
it.each(["reply", "auto_reply", "opt_out", "bounce"] as const)(
  "stops after %s even when already reserved",
  (kind) => {
    const halted = transition(
      reserved,
      { ...key, mode: "log", event: { ...touched, kind, channel: "gmail" } },
      date,
    )!;
    expect(halted.due).toBeNull();
    expect(eligible(halted)).toBe(false);
    expect(
      transition(
        halted,
        { ...key, mode: "edit", stage: "contacted", note: "", due: "2027-01-01" },
        date,
      ),
    ).toBeNull();
  },
);
it("keeps a requested proposal in the same record and allows only one follow-up", () => {
  const p: Prospect = {
    ...base,
    stage: "proposal",
    events: [
      pitch,
      { ...pitch, id: "2", kind: "reply", at: "2026-12-21T21:12:00Z" },
      { ...pitch, channel: "resend", kind: "proposal", at: "2026-12-21T21:20:00Z", id: "3" },
    ],
  };
  const send = transition(p, claim, date)!;
  expect(send.stage).toBe("sending");
  expect(
    transition(send, { ...key, mode: "log", event: { ...touched, channel: "resend" } }, date)
      ?.stage,
  ).toBe("closed");
});
it("validates private inserts and refuses malformed source links and duplicate events", () => {
  expect(seed.safeParse([{ ...base, revision: 0 }]).success).toBe(true);
  expect(seed.safeParse([base]).success).toBe(false);
  expect(
    activity.safeParse({ ...pitch, link: "https://www.linkedin.com.example.org/test" }).success,
  ).toBe(false);
  expect(prospect.safeParse({ ...base, events: [pitch, pitch] }).success).toBe(false);
});

it("keeps personal reminders separate from any permission to send", () => {
  const plan = {
    ...key,
    mode: "edit",
    stage: "replied",
    review: "2026-12-23",
    nextStep: "Confirm the time",
    note: "Keep this note",
    due: null,
  } as const;
  const row = transition(base, plan, date)!;
  expect(row).toMatchObject({ review: plan.review, nextStep: plan.nextStep, due: null });
  expect(canReserve(row, "2027-01-01")).toBe(false);
  const reply = { ...touched, kind: "reply" as const };
  const replied = transition(row, { ...key, mode: "log", event: reply }, date)!;
  expect(replied).toMatchObject({
    review: plan.review,
    nextStep: plan.nextStep,
    note: plan.note,
    due: null,
  });
  expect(transition(replied, { ...plan, stage: "proposal", due: plan.review }, date)).toBeNull();
  expect(transition(replied, { ...plan, revision: 42 }, date)).toBeNull();
  expect(transition(replied, { ...plan, review: null }, date)?.review).toBeNull();
  expect(transition(replied, { ...plan, review: "2027-02-31" }, date)).toBeNull();
});

it("clears reminders on closing or opting out and preserves notes", () => {
  const row = { ...base, review: "2026-12-23", nextStep: "Review brief" };
  for (const stage of ["declined", "closed", "opted_out"] as const) {
    const updated = transition(
      row,
      { ...key, mode: "edit", stage, due: base.due, note: "Retain" },
      date,
    );
    expect(updated).toMatchObject({ stage, due: null, review: null, note: "Retain" });
  }
  const stopped = transition(
    row,
    { ...key, mode: "log", event: { ...touched, kind: "opt_out" } },
    date,
  )!;
  expect(stopped.review).toBeNull();
  expect(
    transition(stopped, { ...key, mode: "edit", stage: "contacted", due: null, note: "" }, date),
  ).toBeNull();
});

it("accepts legacy rows and preserves a proposal schedule when only the reminder changes", () => {
  expect(prospect.parse(base)).toEqual(base);
  const updated = transition(
    base,
    { ...key, mode: "edit", stage: "proposal", due: base.due, review: "2026-12-23", note: "" },
    date,
  )!;
  expect(updated.due).toBe(base.due);
  expect(canReserve(updated, "2026-12-23")).toBe(false);
  expect(canReserve(updated, "2026-12-29")).toBe(true);
});

it.each(["meeting", "negotiating"] as const)(
  "retains the %s stage, brief and owner tools after an acknowledgment",
  (stage) => {
    const planned = transition(
      base,
      {
        ...key,
        mode: "edit",
        stage,
        note: "Notes",
        due: base.due,
        review: "2027-01-05",
        nextStep: "Ask for timing",
        brief: "## Questions\nWho will review the pilot?",
      },
      date,
    )!;
    expect(planned.due).toBeNull();
    expect(canReserve(planned, "2027-01-05")).toBe(false);
    const updated = transition(
      planned,
      { ...key, mode: "log", event: { ...touched, kind: "ack" } },
      date,
    )!;
    expect(updated).toMatchObject({
      stage,
      review: planned.review,
      nextStep: planned.nextStep,
      brief: planned.brief,
      due: null,
    });
    const inline = transition(
      updated,
      { ...key, mode: "edit", stage: "booked", due: null, note: updated.note },
      date,
    )!;
    expect(inline).toMatchObject({
      stage: "booked",
      note: planned.note,
      brief: planned.brief,
      review: planned.review,
      nextStep: planned.nextStep,
    });
    expect(
      transition(
        updated,
        { ...key, mode: "log", event: { ...touched, id: "stop", kind: "opt_out" } },
        date,
      ),
    ).toMatchObject({ stage: "opted_out", review: null, due: null });
  },
);
