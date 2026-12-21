import type { Dashboard, Metric, Project } from "./hq-types";
import { openSignals } from "./status";

// Each drawer receives only its own project's display fields. Keep
// the same metric from separate reporters or in different units independent.
export function projectDetail(
  project: Project,
  { metrics, signals, tasks }: Pick<Dashboard, "metrics" | "signals" | "tasks">,
) {
  const { slug, name, stage, updated_at, next_milestone } = project;
  const groups = new Map<string, Metric[]>();
  for (const m of metrics) {
    if (m.project_slug !== slug || !Number.isFinite(Date.parse(m.as_of))) continue;
    const key = JSON.stringify([m.metric, m.source, m.unit ?? "count"]);
    const group = groups.get(key);
    if (group) group.push(m);
    else groups.set(key, [m]);
  }
  const histories = Array.from(groups, ([key, group]) => {
    group.sort((a, b) => Date.parse(a.as_of) - Date.parse(b.as_of) || a.id - b.id);
    const { metric, source, unit, as_of } = group[group.length - 1];
    return {
      key,
      metric,
      source,
      unit,
      as_of,
      points: group.map(({ as_of, value }) => ({ at: as_of, value })),
    };
  }).sort((a, b) => Date.parse(b.as_of) - Date.parse(a.as_of) || a.metric.localeCompare(b.metric));
  return {
    slug,
    name,
    stage,
    updated_at,
    next_milestone,
    histories,
    issues: openSignals(signals.filter((s) => s.project_slug === slug)).map(
      ({ id, source, title, severity, last_seen, url }) => ({
        id,
        source,
        title,
        severity,
        last_seen,
        url,
      }),
    ),
    tasks: tasks
      .filter((t) => t.project_slug === slug && t.status !== "done" && t.status !== "dropped")
      .sort(
        (a, b) =>
          a.priority.localeCompare(b.priority) ||
          (a.due_on ?? "9999-12-31").localeCompare(b.due_on ?? "9999-12-31"),
      )
      .map(({ id, title, priority, owner, status, due_on, source_url }) => ({
        id,
        title,
        priority,
        owner,
        status,
        due_on,
        source_url,
      })),
  };
}

export type ProjectDetail = ReturnType<typeof projectDetail>;
