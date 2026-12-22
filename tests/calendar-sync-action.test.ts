import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { syncMeeting } from "@/app/(hq)/partnerships/sync/actions";
import { isOwner } from "@/lib/auth";
import { readOutreach, writeOutreach } from "@/lib/hq";
import { prospect, type Prospect } from "@/lib/outreach";

vi.mock("@/lib/auth", () => ({ isOwner: vi.fn() }));
vi.mock("@/lib/hq", () => ({ readOutreach: vi.fn(), writeOutreach: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const row: Prospect = {
  id: "demo",
  revision: 2,
  company: "Demo",
  name: "Team",
  email: "",
  topic: "Calendar",
  amount: null,
  stage: "meeting",
  note: "Private",
  due: null,
  events: [{ id: "a", kind: "pitch", channel: "gmail", body: "Demo", at: "2026-12-20T14:00:00Z" }],
  meeting: { date: "2027-01-05", start: "09:30" },
};
const request = { lead: row.id, revision: row.revision, events: [], reserve: true };
const baseline = { start: "2027-01-05T14:30:00.000Z", end: "2027-01-05T14:50:00.000Z" };
const event = {
  ...baseline,
  id: "event123",
  updated: "2026-12-20T14:15:00Z",
  recurring: false,
  status: "confirmed",
  owned: true,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
  vi.mocked(isOwner).mockResolvedValue(true);
  vi.mocked(readOutreach).mockResolvedValue([row]);
});

afterEach(() => {
  vi.useRealTimers();
});

it("requires the owner before exposing or changing any prospect", async () => {
  vi.mocked(isOwner).mockResolvedValue(false);
  expect(await syncMeeting(request)).toMatchObject({
    ok: false,
    error: expect.stringMatching(/owner/),
  });
  expect(readOutreach).not.toHaveBeenCalled();
  expect(writeOutreach).not.toHaveBeenCalled();
});

it("rejects malformed, recurring or unconfirmed events before reading the board", async () => {
  for (const input of [
    null,
    { ...request, revision: 0 },
    { ...request, events: [{ ...event, recurring: true }] },
    { ...request, events: [{ ...event, status: "cancelled" }] },
    { ...request, events: [{ ...event, url: "https://example.com/calendar/event?eid=abc" }] },
  ]) {
    expect(await syncMeeting(input)).toMatchObject({ ok: false });
  }
  expect(readOutreach).not.toHaveBeenCalled();
  expect(writeOutreach).not.toHaveBeenCalled();
});

it("returns only the winning reservation when two workers read the same revision", async () => {
  let stored = row;
  vi.mocked(writeOutreach).mockImplementation(async ([next]) => {
    if (next.revision !== stored.revision) return 0;
    stored = prospect.parse({ ...next, revision: next.revision + 1 });
    return 1;
  });
  const results = await Promise.all([syncMeeting(request), syncMeeting(request)]);
  expect(writeOutreach).toHaveBeenCalledTimes(2);
  expect(stored.google?.pending?.target).toEqual(baseline);
  expect(stored.revision).toBe(row.revision + 1);
  expect(results.filter((r) => r.ok)).toEqual([
    { ok: true, data: expect.stringContaining("HQ-" + stored.google!.pending!.key) },
  ]);
  expect(results.find((r) => !r.ok)).toMatchObject({ error: expect.stringMatching(/revision/i) });
  expect(revalidatePath).toHaveBeenCalledTimes(2);
  expect(revalidatePath).toHaveBeenCalledWith("/partnerships");
  expect(revalidatePath).toHaveBeenCalledWith("/partnerships/sync");
});

it("does not write or invalidate views when the linked event matches", async () => {
  const google = { eventId: event.id, updated: event.updated, baseline };
  vi.mocked(readOutreach).mockResolvedValue([{ ...row, google }]);
  expect(await syncMeeting({ ...request, events: [event] })).toMatchObject({ ok: true });
  expect(writeOutreach).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

it("withholds authorization after a rejected or uncertain write and never retries", async () => {
  vi.mocked(writeOutreach)
    .mockResolvedValueOnce(0)
    .mockRejectedValueOnce(new Error("private detail"));
  expect(await syncMeeting(request)).toMatchObject({
    ok: false,
    error: expect.stringMatching(/revision/i),
  });
  const uncertain = await syncMeeting(request);
  expect(uncertain).toMatchObject({ ok: false, error: expect.stringMatching(/do not repeat/i) });
  expect(uncertain.error).not.toContain("private detail");
  expect(writeOutreach).toHaveBeenCalledTimes(2);
  expect(revalidatePath).not.toHaveBeenCalled();
});

it("reserves a confirmed invitation and saves its meeting in one write before any live wake", async () => {
  vi.mocked(readOutreach).mockResolvedValueOnce([{ ...row, meeting: null }]);
  vi.mocked(writeOutreach).mockResolvedValueOnce(1);
  expect(await syncMeeting({ ...request, schedule: row.meeting })).toMatchObject({
    ok: true,
    data: expect.stringContaining("Reserved CREATE"),
  });
  expect(writeOutreach).toHaveBeenCalledTimes(1);
  expect(vi.mocked(writeOutreach).mock.calls[0][0][0]).toMatchObject({
    meeting: row.meeting,
    google: { pending: { target: baseline } },
  });
});
