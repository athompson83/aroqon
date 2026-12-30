import { expect, test } from "vitest";
import { publicStep, serverStep, windowCounts, funnelRows } from "./nremt-funnel";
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
