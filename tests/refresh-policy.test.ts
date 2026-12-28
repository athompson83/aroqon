import { it, expect } from "vitest";
import { refreshDue, refreshInterval } from "@/lib/refresh-policy";

it("keeps interactive work fresh and reduces snapshot polling to 30 times an hour", () => {
  for (const path of ["/", "/todo", "/mail", "/partnerships", "/files"])
    expect(refreshInterval(path)).toBe(20_000);
  for (const path of ["/apps", "/reports", "/analytics", "/youtube", "/affiliates", "/business"])
    expect(3600000 / refreshInterval(path)).toBe(30);
});
it("collapses paired resume events and skips hidden and pending refreshes", () => {
  expect(refreshDue(10_000, 5000, false, true)).toBe(true);
  expect(refreshDue(10_010, 10_000, false, true)).toBe(false);
  expect(refreshDue(35_000, 10_000, true, true)).toBe(false);
  expect(refreshDue(35_000, 10_000, false, false)).toBe(false);
});
