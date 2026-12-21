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
