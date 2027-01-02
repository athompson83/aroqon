import { expect, test } from "vitest";
import {
  publicStep,
  serverStep,
  windowCounts,
  funnelRows,
  freeStep,
  freeRows,
  freeCounts,
} from "./nremt-funnel";
test("public clients cannot submit paid events or extra data", () => {
  expect(publicStep.safeParse({ v: 6, path: "direct", stage: "landing" }).success).toBe(true);
  for (const value of [
    { stage: "monthly" },
    { stage: "account" },
    { stage: "started", answer: 1 },
    { stage: "started", path: "sample" },
  ])
    expect(publicStep.safeParse({ v: 6, path: "direct", ...value }).success).toBe(false);
  expect(
    serverStep.safeParse({ stage: "monthly", path: "sample", receipt: "a".repeat(64) }).success,
  ).toBe(true);
});
test("separate actual completions from intent and unlinked buyers", () => {
  const day = "2027-01-06";
  const rows = funnelRows.parse(
    [
      ["landing", "direct", 100],
      ["started", "direct", 24],
      ["completed", "direct", 12],
      ["signup", "sample", 8],
      ["account", "sample", 3],
      ["account", "other", 5],
      ["stripe_monthly", "all", 1],
      ["stripe_checkout", "all", 4],
      ["stripe_pass", "all", 1],
    ].map(([stage, path, hits]) => ({ day, stage, path, hits })),
  );
  const s = windowCounts(rows, day, 1);
  expect(s.startRate).toBe("24.0%");
  expect(s.finishRate).toBe("50.0%");
  expect(s.accountRate).toBe("25.0%");
  expect(s.total("account")).toBe(8);
  expect(s.paidRate).toBe("50.0%");
  expect(windowCounts(rows, day, 7).paidRate).toBe("—");
  expect(windowCounts(rows, "2027-01-05", 1).startRate).toBe("—");
});

test("free metrics have a closed vocabulary and reject public outcomes", () => {
  for (const stage of ["checkout", "monthly", "pass", "account"])
    expect(freeStep.safeParse({ v: 7, stage, entry: "home" }).success).toBe(false);
  expect(freeStep.safeParse({ v: 7, stage: "compare", entry: "session" }).success).toBe(true);
  expect(
    freeStep.safeParse({ v: 7, stage: "finished", entry: "workspace", score: 2 }).success,
  ).toBe(false);
  expect(freeStep.safeParse({ v: 7, stage: "review", entry: "workspace" }).success).toBe(false);
  const verified = { stage: "checkout", path: "other", receipt: "b".repeat(64), entry: "cody" };
  expect(serverStep.safeParse(verified).success).toBe(true);
  expect(serverStep.safeParse({ ...verified, stage: "pass" }).success).toBe(false);
  expect(
    serverStep.safeParse({ ...verified, entry: undefined, stage: "pass", link: "a".repeat(64) })
      .success,
  ).toBe(true);
});
test("free workspace results separate surfaces, dates and paid products", () => {
  const day = "2027-01-01";
  const rows = freeRows.parse([
    { day, entry: "workspace", stage: "workspace", hits: 5 },
    { day, entry: "session", stage: "monthly", hits: 2 },
    { day, entry: "home", stage: "pass", hits: 1 },
    { day: "2026-12-31", entry: "session", stage: "monthly", hits: 7 },
  ]);
  const stats = freeCounts(rows, day, day);
  expect(stats.visits).toBe(5);
  expect(stats.sources.find((s) => s.label === "Session results")?.monthly).toBe(2);
  expect(stats.sources.find((s) => s.label === "Dashboard")?.pass).toBe(1);
});

test("Stripe totals require complete and consistent days and ignore returns", () => {
  const day = "2026-12-01",
    end = "2026-12-02";
  const complete = funnelRows.parse([
    { day, stage: "stripe_checkout", path: "all", hits: 1 },
    { day, stage: "stripe_monthly", path: "all", hits: 1 },
    { day, stage: "stripe_pass", path: "all", hits: 0 },
    { day, stage: "monthly", path: "sample", hits: 1 },
    { day, stage: "stripe_monthly", path: "sample", hits: 5 },
  ]);
  expect(windowCounts(complete, day, 1).monthly).toBe(1);
  expect(windowCounts(complete, end, 2).reconciledDays).toBe(1);
  expect(windowCounts(complete, end, 2).monthly).toBeNull();
  expect(windowCounts(complete.slice(0, 2), day, 1).checkout).toBeNull();
  expect(windowCounts([...complete, complete[0]], day, 1).reconciledDays).toBe(0);
  expect(
    windowCounts([{ ...complete[0], hits: 0 }, ...complete.slice(1)], day, 1).reconciledDays,
  ).toBe(0);
  const empty = complete.slice(0, 3).map((r) => ({ ...r, day: end, hits: 0 }));
  expect(windowCounts([...complete, ...empty], end, 2).paidRate).toBe("100.0%");
  expect(windowCounts(empty, end, 1).checkout).toBe(0);
  expect(windowCounts(empty, end, 1).paidRate).toBe("—");
});
