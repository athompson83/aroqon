import { beforeEach, expect, it, vi } from "vitest";
import { outreachAction } from "@/app/(hq)/partnerships/outreach-actions";
import { isOwner } from "@/lib/auth";
import { readOutreach, writeOutreach } from "@/lib/hq";
import { bulkEdit, canReserve, edit, eligible, transition, type Prospect } from "@/lib/outreach";

vi.mock("@/lib/auth", () => ({ isOwner: vi.fn() }));
vi.mock("@/lib/hq", () => ({ readOutreach: vi.fn(), writeOutreach: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const ref = { id: "sample", revision: 4 };
const row: Prospect = {
  ...ref,
  company: "Sample",
  name: "Contact",
  email: "",
  topic: "Partner",
  amount: null,
  stage: "contacted",
  note: "Keep",
  due: "2027-01-08",
  review: "2027-01-04",
  meeting: { date: "2027-01-05", start: "13:30", end: "13:50" },
  google: {
    eventId: "abc123",
    updated: "2026-12-20T17:00:00Z",
    baseline: { start: "2027-01-05T18:30:00.000Z", end: "2027-01-05T18:50:00.000Z" },
  },
  events: [
    {
      id: "one",
      at: "2026-12-20T15:00:00Z",
      channel: "linkedin",
      kind: "pitch",
      body: "Existing message",
    },
  ],
};
const change = { ...ref, mode: "edit", stage: "contacted", note: row.note, due: row.due } as const;
const email = "Contact+Team@example.org";

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isOwner).mockResolvedValue(true);
  vi.mocked(readOutreach).mockResolvedValue([row]);
  vi.mocked(writeOutreach).mockResolvedValue(1);
});

it("fills a missing address and preserves the message thread, meeting, eligibility and due date", async () => {
  expect(await outreachAction({ ...change, email: " " + email + " " })).toEqual({
    ok: true,
    data: 1,
  });
  expect(writeOutreach).toHaveBeenCalledExactlyOnceWith([{ ...row, email }]);
  const saved = vi.mocked(writeOutreach).mock.calls[0][0][0];
  expect(eligible(saved)).toBe(eligible(row));
  expect(canReserve(saved, row.due!)).toBe(canReserve(row, row.due!));
  expect(transition(saved, { ...change, note: "Changed" })).toEqual({ ...saved, note: "Changed" });
  expect(
    transition(saved, { ...ref, mode: "reserve" }, new Date("2027-01-09T12:00:00Z"))?.email,
  ).toBe(email);
  const reply = { ...row.events[0], id: "two", kind: "reply", at: "2026-12-21T15:00:00Z" } as const;
  expect(transition(saved, { ...ref, mode: "log", event: reply }, new Date(reply.at))?.email).toBe(
    email,
  );
});

it("does not restart follow-ups when adding a contact to a replied lead", () => {
  const reply = { ...row.events[0], id: "two", kind: "reply", at: "2026-12-21T15:00:00Z" } as const;
  const replied: Prospect = { ...row, stage: "replied", due: null, events: [...row.events, reply] };
  const saved = transition(replied, { ...change, stage: "replied", due: null, email })!;
  expect(saved).toEqual({ ...replied, email });
  expect(eligible(saved)).toBe(false);
  expect(canReserve(saved, "2027-01-10")).toBe(false);
});

it("rejects invalid, blank, oversized, and bulk email changes", async () => {
  for (const value of [
    "",
    "  ",
    null,
    "user",
    "Contact <team@example.org>",
    "x".repeat(255) + "@example.org",
  ]) {
    expect(edit.safeParse({ ...change, email: value }).success).toBe(false);
    expect(await outreachAction({ ...change, email: value })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/email/i),
    });
  }
  expect(bulkEdit.safeParse({ rows: [ref], changes: { email } }).success).toBe(false);
  expect(readOutreach).not.toHaveBeenCalled();
  expect(writeOutreach).not.toHaveBeenCalled();
});

it("prevents reassignment, stale edits, opt-out edits and changes to reserved contacts", async () => {
  for (const current of [
    { ...row, email: "saved@example.org" },
    { ...row, revision: row.revision + 1 },
    { ...row, stage: "sending" as const, due: null },
    { ...row, stage: "opted_out" as const, due: null, review: null },
  ]) {
    vi.mocked(readOutreach).mockResolvedValueOnce([current]);
    expect(await outreachAction({ ...change, email })).toMatchObject({ ok: false });
  }
  expect(transition(row, { ...change, email, stage: "opted_out" })).toBeNull();
  expect(writeOutreach).not.toHaveBeenCalled();
});

it("checks case-insensitive uniqueness across prospects and handles simultaneous saves", async () => {
  const conflict = {
    ...row,
    id: "other",
    email: email.toLowerCase(),
    stage: "opted_out" as const,
    due: null,
    review: null,
  };
  vi.mocked(readOutreach).mockResolvedValueOnce([row, conflict]);
  const duplicate = await outreachAction({ ...change, email });
  expect(duplicate).toMatchObject({ ok: false, error: expect.stringMatching(/another prospect/i) });
  expect(writeOutreach).not.toHaveBeenCalled();
  vi.mocked(writeOutreach).mockRejectedValueOnce(
    new Error("Conflict on partner_outreach_email with private details"),
  );
  expect(await outreachAction({ ...change, email })).toEqual(duplicate);
  expect(JSON.stringify(duplicate)).not.toContain("private details");
});
