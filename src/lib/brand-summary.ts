import type { Dashboard, Metric } from "./hq-types";
import { brands } from "./mail-brands";

const labels = {
  active_subscriptions: "Active subscriptions",
  mrr: "Monthly recurring revenue",
  revenue_30d: "Revenue · 30 days",
  leads_7d: "Leads · 7 days",
};
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const easternDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  dateStyle: "medium",
});

function validReading(m: Metric) {
  if (!Number.isFinite(Date.parse(m.as_of)) || !Number.isFinite(m.value) || !m.source.trim())
    return false;
  if (m.metric === "mrr" || m.metric === "revenue_30d") return m.unit?.toLowerCase() === "usd";
  return (
    (m.metric === "active_subscriptions" || m.metric === "leads_7d") &&
    (m.unit === null || m.unit === "count") &&
    Number.isSafeInteger(m.value) &&
    m.value >= 0
  );
}

// Each reading is a snapshot, not an increment. Keep Axtevi's product figures
// separate, even when an Axtevi-wide snapshot is also present.
function readings(metrics: Metric[], project: string) {
  const rows = metrics
    .filter((m) => m.project_slug === project && validReading(m))
    .sort((a, b) => Date.parse(b.as_of) - Date.parse(a.as_of) || b.id - a.id);

  return Object.entries(labels).flatMap(([metric, label]) => {
    const row = rows.find((m) => m.metric === metric);
    if (!row) return [];
    return [
      {
        project,
        label,
        amount:
          row.unit?.toLowerCase() === "usd"
            ? dollars.format(row.value)
            : row.value.toLocaleString("en-US"),
        date: /^\d{4}-\d{2}-\d{2}$/.test(row.as_of)
          ? row.as_of
          : easternDate.format(Date.parse(row.as_of)),
        source: row.source,
      },
    ];
  });
}

export function buildBrandSummaries({ tasks, metrics }: Pick<Dashboard, "tasks" | "metrics">) {
  function summary(id: string) {
    const business = brands.find((b) => b.id === id)!;
    const open = tasks
      .filter(
        (t) =>
          business.projects.includes(t.project_slug ?? "") &&
          t.status !== "done" &&
          t.status !== "dropped",
      )
      .sort(
        (a, b) =>
          a.priority.localeCompare(b.priority) ||
          (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999"),
      );
    return {
      name: business.label,
      openCount: open.length,
      tasks: open.slice(0, 3).map(({ id, title, project_slug, due_on, status }) => ({
        id,
        title,
        project: project_slug,
        due: due_on,
        blocked: status === "blocked",
      })),
      readings: business.projects.flatMap((project) => readings(metrics, project)),
    };
  }

  return {
    rise: summary("rise"),
    proficiencyai: summary("proficiencyai"),
    axtevi: summary("axtevi"),
    certivo: summary("certivo"),
  };
}

export type BrandSummaries = ReturnType<typeof buildBrandSummaries>;
