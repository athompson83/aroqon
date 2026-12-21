import { describe, expect, it } from "vitest";
import { projectDetail } from "@/lib/project-detail";
import type { Metric, Project, Signal, Task } from "@/lib/hq-types";

const project = { slug: "example", name: "Example" } as Project;
const reading: Metric = {
  id: 1,
  metric: "open_prs",
  source: "github",
  project_slug: "example",
  value: 1,
  as_of: "2026-10-05T00:00:00Z",
  unit: null,
};

describe("project detail", () => {
  it("groups dated notes with their readings by metric and unit, preserving zeroes and chronological order across offsets", () => {
    const { histories } = projectDetail(project, {
      metrics: [
        reading,
        { ...reading, id: 2, value: 0, unit: "count", as_of: "2026-10-04T21:00:00-04:00" },
        { ...reading, id: 3, source: "manual" },
        { ...reading, id: 4, unit: "pct" },
        { ...reading, id: 5, project_slug: null },
        { ...reading, id: 6, project_slug: "other" },
        { ...reading, id: 7, as_of: "invalid" },
      ],
      signals: [],
      tasks: [],
    });
    expect(histories).toHaveLength(2);
    expect(histories[0].points.map((p) => p.source)).toEqual(["github", "manual", "github"]);
    expect(histories[0].points.map((p) => p.value)).toEqual([1, 1, 0]);
  });
  it("limits work to open project records and omits private body fields", () => {
    const tasks = ["done", "dropped", "doing", "blocked"].map(
      (status, id) =>
        ({
          id: String(id),
          project_slug: project.slug,
          status,
          priority: "p1",
          detail: "private",
        }) as Task,
    );
    const signals = ["resolved", "muted", "open"].map(
      (status, id) =>
        ({ id: String(id), project_slug: project.slug, status, detail: "private" }) as Signal,
    );
    const detail = projectDetail(project, {
      metrics: [],
      tasks: [...tasks, { ...tasks[2], project_slug: "other" }],
      signals: [...signals, { ...signals[2], project_slug: null }],
    });
    expect(detail.tasks.map((t) => t.status)).toEqual(["doing", "blocked"]);
    expect(detail.issues.map((s) => s.id)).toEqual(["2"]);
    expect(JSON.stringify(detail)).not.toContain("private");
  });
});
