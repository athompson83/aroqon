import { expect, it } from "vitest";
import { buildBrandSummaries } from "@/lib/brand-summary";
import type { Metric, Task } from "@/lib/hq-types";

const task = (title: string, project_slug: string | null, overrides: Partial<Task> = {}): Task => ({
  id: title,
  title,
  project_slug,
  priority: "p2",
  status: "open",
  owner: "owner",
  detail: "private task detail",
  due_on: null,
  source: null,
  source_url: null,
  created_by: "owner",
  created_at: "2026-12-19",
  updated_at: "2026-12-19",
  completed_at: null,
  ...overrides,
});
const metric = (overrides: Partial<Metric> = {}): Metric => ({
  id: 1,
  metric: "active_subscriptions",
  project_slug: "proficiencyai",
  value: 3,
  unit: "count",
  source: "stripe",
  as_of: "2026-12-20",
  ...overrides,
});

it("groups active tasks by business and previews only the top three by priority and due date", () => {
  const result = buildBrandSummaries({
    metrics: [],
    tasks: [
      task("later", "kynomy"),
      task("done", "captivate", { status: "done" }),
      task("follow up", "captivate", { status: "doing", due_on: "2026-12-22" }),
      task("review", "kynomy", { due_on: "2026-12-21" }),
      task("urgent", "axtevi", { priority: "p0", status: "blocked" }),
      task("archived", "rise", { status: "dropped" }),
      task("other", "certivo"),
      task("unassigned", null),
    ],
  });
  expect(result.axtevi.openCount).toBe(4);
  expect(result.axtevi.tasks.map((t) => t.title)).toEqual(["urgent", "review", "follow up"]);
  expect(result.axtevi.tasks[0].blocked).toBe(true);
  expect(result.rise.openCount).toBe(0);
  expect(result.certivo.openCount).toBe(1);
  expect(JSON.stringify(result)).not.toContain("private task detail");
});

it("keeps real zeroes, dates and sources without crediting portfolio metrics to any product", () => {
  const result = buildBrandSummaries({
    tasks: [],
    metrics: [
      metric({ id: 3, value: 0 }),
      metric({ id: 2 }),
      metric({ as_of: "2026-12-19" }),
      metric({ project_slug: null, value: 500 }),
      metric({ project_slug: "other" }),
      metric({ metric: "mrr", unit: "usd", value: 102.45, project_slug: "kynomy" }),
      metric({ metric: "mrr", unit: "usd", value: 75, project_slug: "captivate" }),
      metric({
        metric: "revenue_30d",
        unit: "usd",
        value: 130,
        project_slug: "rise",
        as_of: "2026-12-21T01:00:00Z",
      }),
    ],
  });
  expect(result.proficiencyai.readings).toEqual([
    {
      project: "proficiencyai",
      label: "Active subscriptions",
      amount: "0",
      date: "2026-12-20",
      source: "stripe",
    },
  ]);
  expect(result.axtevi.readings).toHaveLength(2);
  expect(result.axtevi.readings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ project: "kynomy", amount: "$102.45" }),
      expect.objectContaining({ project: "captivate", amount: "$75.00" }),
    ]),
  );
  expect(result.rise.readings[0]).toMatchObject({ date: "Dec 20, 2026", amount: "$130.00" });
  expect(result.certivo.readings).toEqual([]);
});

it("omits unusable measurements and picks the latest valid reading by timestamp", () => {
  const result = buildBrandSummaries({
    tasks: [],
    metrics: [
      metric({ metric: "mrr", unit: "cents" }),
      metric({ value: -1 }),
      metric({ unit: "usd" }),
      metric({ source: " " }),
      metric({ as_of: "invalid" }),
      metric({ value: NaN }),
      metric({ metric: "open_prs" }),
      metric({ metric: "leads_7d", value: 7, as_of: "2026-12-20T22:00:00-05:00" }),
      metric({ metric: "leads_7d", value: 6, as_of: "2026-12-21T02:00:00Z" }),
    ],
  });
  expect(result.proficiencyai.readings).toEqual([
    expect.objectContaining({ amount: "7", label: "Leads · 7 days" }),
  ]);
});
