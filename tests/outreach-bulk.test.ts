import { beforeEach, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { bulkOutreachAction } from "@/app/(hq)/partnerships/outreach-actions";
import { isOwner } from "@/lib/auth";
import { readOutreach, writeOutreach } from "@/lib/hq";
import type { Prospect } from "@/lib/outreach";

vi.mock("@/lib/auth", () => ({ isOwner: vi.fn() }));
vi.mock("@/lib/hq", () => ({ readOutreach: vi.fn(), writeOutreach: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

function lead(id: string, patch: Partial<Prospect> = {}): Prospect {
  return {
    id,
    revision: 3,
    company: "Example " + id,
    name: "Team",
    email: "",
    topic: "Exercise",
    stage: "contacted",
    amount: 100,
    note: "Note " + id,
    nextStep: "Call " + id,
    brief: "Brief " + id,
    review: "2026-12-24",
    due: "2026-12-29",
    events: [
      { id, kind: "pitch", channel: "linkedin", at: "2026-12-20T15:00:00Z", body: "Pitch " + id },
    ],
    ...patch,
  };
}
const ref = ({ id, revision }: Prospect) => ({ id, revision });
const rows = [ref(lead("a"))];
const changes = { stage: "paused" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isOwner).mockResolvedValue(true);
  vi.mocked(writeOutreach).mockResolvedValue(1);
});

it("checks ownership before accessing private records and hides failure details", async () => {
  vi.mocked(isOwner).mockResolvedValueOnce(false);
  expect(await bulkOutreachAction({ rows, changes })).toMatchObject({ ok: false });
  expect(readOutreach).not.toHaveBeenCalled();
  vi.mocked(readOutreach).mockRejectedValueOnce(new Error("private data"));
  const result = await bulkOutreachAction({ rows, changes });
  expect(result.ok).toBe(false);
  expect(JSON.stringify(result)).not.toContain("private data");
  expect(writeOutreach).not.toHaveBeenCalled();
});

it("requires a bounded, distinct selection and a strict tracking patch", async () => {
  for (const invalid of [
    { rows: [], changes },
    { rows: Array.from({ length: 501 }, (_, i) => ({ id: String(i), revision: 1 })), changes },
    { rows: [...rows, { id: "a", revision: 4 }], changes },
    { rows: [{ id: "a", revision: 0 }], changes },
    { rows: [{ ...rows[0], note: "x" }], changes },
    { rows, changes, mode: "reserve" },
    ...[
      {},
      { review: undefined },
      { stage: "sending" },
      { stage: "opted_out" },
      { review: "2027-02-30" },
      { nextStep: "x".repeat(601) },
      { ...changes, due: null },
      { ...changes, events: [] },
      { ...changes, brief: "x" },
    ].map((patch) => ({ rows, changes: patch })),
  ]) {
    expect(await bulkOutreachAction(invalid)).toMatchObject({ ok: false });
  }
  expect(readOutreach).not.toHaveBeenCalled();
  expect(writeOutreach).not.toHaveBeenCalled();
});

it("preserves each prospect's own records and never creates an automatic follow-up", async () => {
  const leads = [lead("a"), lead("b", { stage: "meeting", due: null })];
  vi.mocked(readOutreach).mockResolvedValue(leads);
  const patch = { stage: "proposal", review: "2027-01-05" };
  expect(await bulkOutreachAction({ rows: leads.map(ref), changes: patch })).toEqual({
    ok: true,
    data: { saved: 2, unchanged: 0, skipped: [], unconfirmed: [] },
  });
  expect(vi.mocked(writeOutreach).mock.calls).toEqual(leads.map((row) => [[{ ...row, ...patch }]]));
});

it("keeps reminders on active stages, clears them on close and supports explicit clearing", async () => {
  const a = lead("a");
  vi.mocked(readOutreach).mockResolvedValue([a]);
  for (const [patch, expected] of [
    [{ stage: "booked" }, { stage: "booked", due: null }],
    [{ stage: "closed" }, { stage: "closed", due: null, review: null }],
    [
      { review: null, nextStep: "  " },
      { review: null, nextStep: "" },
    ],
  ]) {
    await bulkOutreachAction({ rows, changes: patch });
    expect(writeOutreach).toHaveBeenLastCalledWith([{ ...a, ...expected }]);
  }
});

it("skips unavailable, locked, stale and incompatible rows and avoids no-op writes", async () => {
  const leads = [
    lead("busy", { stage: "sending", due: null }),
    lead("opt", { stage: "opted_out", due: null, review: null }),
    lead("final", { stage: "declined", due: null, review: null }),
    lead("stale"),
    lead("same", { review: "2027-01-05" }),
  ];
  vi.mocked(readOutreach).mockResolvedValue(
    leads.map((row) => (row.id === "stale" ? { ...row, revision: 4 } : row)),
  );
  const result = await bulkOutreachAction({
    rows: [...leads.map(ref), ref(lead("missing"))],
    changes: { review: "2027-01-05" },
  });
  expect(result).toEqual({
    ok: true,
    data: {
      saved: 0,
      unchanged: 1,
      skipped: ["busy", "opt", "final", "stale", "missing"],
      unconfirmed: [],
    },
  });
  expect(writeOutreach).not.toHaveBeenCalled();
});

it("reports concurrent edits separately from unconfirmed saves and refreshes once", async () => {
  const leads = [lead("raced"), lead("unknown"), lead("ok")];
  vi.mocked(readOutreach).mockResolvedValue(leads);
  vi.mocked(writeOutreach)
    .mockResolvedValueOnce(0)
    .mockRejectedValueOnce(new Error("private data"));
  const result = await bulkOutreachAction({
    rows: leads.map(ref),
    changes: { nextStep: "  Review  " },
  });
  expect(result).toEqual({
    ok: true,
    data: { saved: 1, unchanged: 0, skipped: ["raced"], unconfirmed: ["unknown"] },
  });
  expect(writeOutreach).toHaveBeenCalledTimes(3);
  expect(writeOutreach).toHaveBeenCalledWith([{ ...leads[2], nextStep: "Review" }]);
  expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/partnerships");
});

it("saves more than 50 selections in bounded parallel singleton writes", async () => {
  const leads = Array.from({ length: 110 }, (_, i) => lead(String(i)));
  vi.mocked(readOutreach).mockResolvedValue(leads);
  let active = 0;
  let peak = 0;
  vi.mocked(writeOutreach).mockImplementation(async () => {
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    return 1;
  });
  const result = await bulkOutreachAction({ rows: leads.map(ref), changes });
  expect(result).toEqual({
    ok: true,
    data: { saved: leads.length, unchanged: 0, skipped: [], unconfirmed: [] },
  });
  expect(peak).toBeGreaterThan(1);
  expect(peak).toBeLessThanOrEqual(6);
  expect(readOutreach).toHaveBeenCalledTimes(1);
  expect(vi.mocked(writeOutreach).mock.calls).toEqual(
    leads.map((row) => [[{ ...row, ...changes, due: null }]]),
  );
  expect(revalidatePath).toHaveBeenCalledTimes(1);
});
