import { expect, it } from "vitest";
import { matchedLeadIds, reconcile, syncInput, syncState } from "@/lib/calendar-sync";
import { edit, prospect, seed, transition, type Prospect } from "@/lib/outreach";

const now = new Date("2027-01-01T12:00:00Z");
const key = "a18110dc-ee11-4c2b-a557-a7e32a79d504";
const lead: Prospect = {
  id: "example",
  company: "Example",
  name: "Sample",
  email: "contact@example.org",
  topic: "Test",
  stage: "contacted",
  amount: null,
  revision: 5,
  note: "Private",
  due: "2027-01-09",
  review: "2027-01-03",
  events: [
    { id: "one", at: "2026-12-22T10:00:00Z", kind: "pitch", body: "Test", channel: "gmail" },
  ],
};
const event = {
  id: "abc123450",
  start: "2027-01-05T10:00:00-05:00",
  end: "2027-01-05T10:20:00-05:00",
  updated: "2026-12-30T10:00:00.123456Z",
  owned: true,
  status: "confirmed",
  recurring: false,
  summary: "Partnership: Example",
  url: "https://www.google.com/calendar/event?eid=c2FtcGxl",
};
const meeting = { date: "2027-01-05", start: "10:00", end: "10:20" };
const other = {
  ...event,
  id: "second1234",
  start: "2027-02-05T15:00:00Z",
  end: "2027-02-05T15:20:00Z",
};
const moved = { ...other, id: event.id, summary: "New title", updated: "2027-01-01T10:10:00Z" };
const scheduled = { ...lead, meeting };
const run = (row: Prospect, events: unknown[], date = now, reserve = true) =>
  reconcile(
    [row],
    syncInput.parse({ lead: row.id, revision: row.revision, events, reserve }),
    date,
    key,
  );
function saved(result: ReturnType<typeof run>) {
  if (!("row" in result)) throw new Error(result.message);
  return prospect.parse({ ...result.row, revision: result.row.revision + 1 });
}
const linked = saved(run(scheduled, [event]));

it("adopts the one existing event without changing anything else or writing again", () => {
  const invited = { ...event, summary: "Example × Partner | Planning", contact: lead.email };
  const result = run(scheduled, [invited]);
  expect(result.action).toBe("link");
  expect(saved(result)).toEqual(linked);
  expect(linked).toEqual({
    ...scheduled,
    revision: 6,
    google: {
      eventId: event.id,
      url: event.url,
      updated: event.updated,
      previous: [],
      baseline: { start: "2027-01-05T15:00:00.000Z", end: "2027-01-05T15:20:00.000Z" },
    },
  });
  expect(run(linked, [{ ...event, summary: "Renamed", updated: moved.updated }]).action).toBe(
    "same",
  );
  expect(syncState(linked)).toBe("linked");
});

it("imports Google-first events and time edits without using personal events or overwriting other fields", () => {
  expect(syncState(lead)).toBe("none");
  const created = run(lead, [event]);
  expect(created.action).toBe("import");
  expect(saved(created)).toEqual(linked);
  const movedRow = saved(run(linked, [moved]));
  expect(movedRow).toMatchObject({
    ...scheduled,
    revision: 7,
    meeting: { ...meeting, date: "2027-02-05" },
  });
  expect(run(movedRow, [moved]).action).toBe("same");
  expect(run(movedRow, [event]).action).toBe("hold");
  expect(run(lead, [{ ...event, summary: "Other" }]).action).toBe("hold");
  expect(run(lead, [{ ...event, owned: false }]).action).toBe("hold");
  expect(run(lead, [{ ...event, owned: false, contact: lead.email }]).action).toBe("import");
  expect(run(lead, [{ ...event, contact: "other@example.org" }]).action).toBe("hold");
  expect(run(lead, []).action).toBe("hold");
});

it("reserves a single private create with a default duration and recovers a lost response by marker", () => {
  const first = { ...lead, meeting: { date: meeting.date, start: meeting.start } };
  const plan = run(first, []);
  expect(plan).toMatchObject({ action: "create", key, target: linked.google!.baseline });
  const reserved = saved(plan);
  expect(syncState(reserved)).toBe("pending");
  expect(run(reserved, []).action).toBe("hold");
  expect(run(reserved, [event]).action).toBe("hold");
  expect(run(reserved, [{ ...other, key }]).action).toBe("hold");
  const done = saved(run(reserved, [{ ...event, key }]));
  expect(done.meeting).toEqual(first.meeting);
  expect(done.google?.pending).toBeUndefined();
  expect(run(done, [event]).action).toBe("same");
  expect(run(first, [], now, false).action).toBe("hold");
});

it("reschedules by original ID only and reconciles once with no feedback loop", () => {
  const edited = { ...linked, meeting: { ...meeting, date: "2027-02-05" } };
  expect(syncState(edited)).toBe("pending");
  expect(run(edited, [{ ...event, owned: false }]).action).toBe("hold");
  const move = run(edited, [event]);
  expect(move).toMatchObject({ action: "move", row: { google: { eventId: event.id } } });
  const pending = saved(move);
  expect(run(pending, [event]).action).toBe("hold");
  expect(run(pending, []).action).toBe("hold");
  const done = saved(run(pending, [moved]));
  expect(done.google?.eventId).toBe(event.id);
  expect(run(done, [moved]).action).toBe("same");
  expect(run(edited, [moved]).action).toBe("link");
  expect(run({ ...edited, meeting: { ...meeting, date: "2027-03-02" } }, [moved]).action).toBe(
    "hold",
  );
});

it("holds ambiguous or missing events, duplicate IDs, disabled leads and stale requests", () => {
  for (const events of [[], [other], [event, other], [event, event]])
    expect(run(linked, events).action).toBe("hold");
  expect(run(lead, [other, event]).action).toBe("hold");
  expect(run({ ...linked, meeting: null }, [event]).action).toBe("hold");
  for (const stage of ["sending", "declined", "opted_out", "closed"] as const) {
    expect(syncState({ ...linked, stage })).toBe("paused");
    expect(run({ ...linked, stage }, [moved]).action).toBe("hold");
  }
  const req = syncInput.parse({ lead: lead.id, revision: lead.revision, events: [event] });
  expect(reconcile([linked], req, now, key).action).toBe("hold");
  expect(reconcile([lead, { ...linked, id: "another" }], req, now, key).action).toBe("hold");
});

it("retires past links for a separate meeting without moving or reimporting history", () => {
  const later = new Date("2027-01-10T12:00:00Z");
  const plan = run({ ...linked, meeting: { ...meeting, date: "2027-02-05" } }, [event], later);
  expect(plan.action).toBe("create");
  expect(saved(plan).google?.previous).toEqual([event.id]);
  const fresh = saved(run(linked, [event, other], later));
  expect(fresh.google).toMatchObject({ eventId: other.id, previous: [event.id] });
  expect(run(fresh, [event, other], later).action).toBe("hold");
  expect(run(scheduled, [], later).action).toBe("hold");
});

it("rejects overbroad input, recurring events and unsafe URLs, and protects the link on normal edits", () => {
  for (const invalid of [
    { recurring: true },
    { status: "cancelled" },
    { url: "https://example.org/calendar/event?eid=x" },
    { url: "https://www.google.com@evil.example/calendar/event?eid=x" },
    { id: ".. /" },
    { description: "Private" },
  ]) {
    expect(
      syncInput.safeParse({
        lead: lead.id,
        revision: lead.revision,
        events: [{ ...event, ...invalid }],
      }).success,
    ).toBe(false);
  }
  const change = {
    id: lead.id,
    revision: linked.revision,
    mode: "edit",
    note: "Changed",
    stage: "contacted",
    due: lead.due,
  } as const;
  expect(transition(linked, change)?.google).toEqual(linked.google);
  expect(edit.safeParse({ ...change, google: linked.google }).success).toBe(false);
  expect(seed.safeParse([{ ...linked, revision: 0 }]).success).toBe(false);
});

it("holds wrong reservation markers, wrong contacts and paused leads", () => {
  const pending = saved(run(scheduled, []));
  expect(
    run(pending, [{ ...event, key: "e48cc839-02a2-434a-bb13-7aef9322782c", contact: lead.email }])
      .action,
  ).toBe("hold");
  expect(
    run({ ...lead, stage: "replied", due: null }, [
      { ...event, contact: "another@example.org", summary: "Lunch" },
    ]).action,
  ).toBe("hold");
  expect(run({ ...scheduled, stage: "paused", due: null }, []).action).toBe("hold");
});

it("matches organizer or guest by exact email without relying on a meeting title", () => {
  for (const observation of [
    { ...event, summary: "Lunch", contact: " CONTACT@Example.org " },
    { ...event, summary: undefined, owned: false, participants: ["Contact@Example.org"] },
    { ...event, summary: "Intro", participants: ["team@example.org", lead.email, lead.email] },
  ]) {
    const result = run(lead, [observation]);
    expect(result.action).toBe("import");
    // Neither the guest list nor the title should be stored with the link.
    expect(saved(result)).toEqual(linked);
  }
  const invite = { ...event, summary: "Discussion", participants: [lead.email] };
  expect(run(scheduled, [invite]).action).toBe("link");
  expect(run(saved(run(scheduled, [])), [invite]).action).toBe("link");
  expect(run({ ...scheduled, meeting: { ...meeting, start: "09:30" } }, [invite]).action).toBe(
    "hold",
  );
});

it("matches only complete addresses, without guessing aliases or domains", () => {
  const rows = [lead, { ...lead, id: "blank", email: "" }];
  expect(matchedLeadIds(rows, ["  CONTACT@Example.org ", lead.email])).toEqual([lead.id]);
  for (const address of [
    "",
    "team@example.org",
    "contact+dev@example.org",
    "con.tact@example.org",
  ]) {
    expect(matchedLeadIds(rows, [address])).toEqual([]);
  }
  expect(
    run(lead, [{ ...event, participants: ["unknown@example.org"], summary: "Intro" }]).action,
  ).toBe("hold");
  expect(run(lead, [{ ...event, participants: ["unknown@example.org"] }]).action).toBe("import");
});

it("rejects conflicting verified contacts and ambiguous matches, even with a matching title", () => {
  const second: Prospect = { ...lead, id: "second", company: "New", email: "new@example.org" };
  function compare(other: Prospect, participants: string[], contact?: string) {
    return reconcile(
      [lead, other],
      syncInput.parse({
        lead: lead.id,
        revision: lead.revision,
        events: [{ ...event, participants, contact }],
      }),
      now,
      key,
    ).action;
  }
  expect(compare(second, [second.email])).toBe("hold");
  expect(compare(second, [lead.email, second.email])).toBe("hold");
  expect(compare(second, [second.email], lead.email)).toBe("hold");
  expect(compare(second, [lead.email], "unverified@example.org")).toBe("hold");
  expect(compare({ ...second, stage: "paused", due: null }, [second.email, lead.email])).toBe(
    "hold",
  );
  expect(compare({ ...second, email: lead.email.toUpperCase() }, [lead.email])).toBe("hold");
  const reserved = saved(run(scheduled, []));
  const request = syncInput.parse({
    lead: reserved.id,
    revision: reserved.revision,
    events: [{ ...event, key, participants: [second.email] }],
  });
  expect(reconcile([reserved, second], request, now, key).action).toBe("hold");
});

it("keeps linked event identity when the title and participants change", () => {
  const second = { ...lead, id: "second", company: "New", email: "new@example.org" };
  const request = syncInput.parse({
    lead: linked.id,
    revision: linked.revision,
    events: [{ ...moved, participants: [second.email] }],
  });
  const result = reconcile([linked, second], request, now, key);
  expect(result.action).toBe("import");
  expect(saved(result).google?.eventId).toBe(event.id);
});

it("rejects malformed or oversized participant lists", () => {
  for (const participants of [
    ["Display name <contact@example.org>"],
    [" "],
    [4],
    Array(201).fill(lead.email),
  ]) {
    expect(
      syncInput.safeParse({
        lead: lead.id,
        revision: lead.revision,
        events: [{ ...event, participants }],
      }).success,
    ).toBe(false);
  }
});
