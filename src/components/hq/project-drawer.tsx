"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, X } from "lucide-react";
import { Dot, Sparkline } from "./ui";
import { formatValue } from "@/lib/analytics";
import { brandForProject } from "@/lib/mail-brands";
import type { ProjectDetail } from "@/lib/project-detail";
import { canceledAttempt, currentReading, type ProjectStatus } from "@/lib/status";
import { cn } from "@/lib/utils";

const accent = "text-teal-700 dark:text-teal-300";
const timestamp = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});
function stamp(at: string) {
  return Number.isFinite(Date.parse(at)) ? timestamp.format(new Date(at)) : "Date unavailable";
}

function Evidence({ title, url }: { title: string; url: string | null }) {
  if (!url || !/^https:\/\//.test(url)) return <span>{title}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(accent, "hover:underline")}
    >
      {title} <ArrowUpRight aria-hidden className="inline size-4" />
    </a>
  );
}

function History({ series, nowMs }: { series: ProjectDetail["histories"][number]; nowMs: number }) {
  const { points, metric, unit, as_of } = series;
  const names: Record<string, string> = {
    open_prs: "Open PRs",
    failing_prs: "Failing PRs",
    stale_prs: "Stale PRs",
    merged_prs_7d: "Merged PRs · 7 days",
    prod_deploy_ok: "Production deployment attempt",
    alerts_7d: "Alerts · 7 days",
    open_issues: "Open issues",
    mrr: "Monthly recurring revenue",
    revenue_30d: "Revenue · 30 days",
    active_subscriptions: "Active subscriptions",
  };
  const label = Object.hasOwn(names, metric) ? names[metric] : metric.replace(/[._]/g, " ");
  const [expanded, setExpanded] = useState(false);
  const show = (value: number, source: string) => {
    if (metric === "prod_deploy_ok" && canceledAttempt(value, source)) return "Canceled";
    if (metric === "prod_deploy_ok" && (value === 1 || value === 0))
      return value === 1 ? "Ready" : "Not ready";
    if (unit === "usd")
      return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
    return formatValue(value, unit);
  };
  return (
    <details
      className="group border-b last:border-0"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-3 hover:bg-muted/50">
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground group-open:rotate-90"
        />
        <span className="min-w-0 flex-1">
          <span className="font-medium">{label}</span>
          <span className="block text-xs text-muted-foreground">
            {stamp(as_of)}
            {!currentReading(as_of, nowMs) && (
              <span className="text-amber-700 dark:text-amber-300"> · Stale</span>
            )}
          </span>
        </span>
        <span
          aria-hidden
          className="hidden sm:block [&_svg]:text-teal-600 dark:[&_svg]:text-teal-300"
        >
          <Sparkline points={points} />
        </span>
        <span className="text-right tabular-nums">
          <strong>{show(points[points.length - 1].value, points[points.length - 1].source)}</strong>
          <span className="block text-xs text-muted-foreground">
            {points.length} {points.length === 1 ? "reading" : "readings"}
          </span>
        </span>
      </summary>
      {expanded && (
        <div
          role="region"
          aria-label={metric + " readings"}
          tabIndex={0}
          className="mb-3 max-h-56 overflow-auto rounded-lg border bg-background px-3 focus-visible:outline-2"
        >
          <table className="w-full text-xs tabular-nums">
            <caption className="sr-only">{label} readings, newest first</caption>
            <thead className="sticky top-0 bg-background text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 text-left">
                  Recorded
                </th>
                <th scope="col" className="text-right">
                  Value
                </th>
              </tr>
            </thead>
            <tbody>
              {points
                .slice()
                .reverse()
                .map(({ at, value, source }, i) => (
                  <tr key={i} className="border-t">
                    <td className="py-2">
                      <time dateTime={at}>{stamp(at)}</time>
                      {source && (
                        <details className="mt-1 text-muted-foreground">
                          <summary className="w-fit cursor-pointer hover:text-foreground">
                            Source
                          </summary>
                          <p className="mt-1 pr-3 leading-relaxed">{source}</p>
                        </details>
                      )}
                    </td>
                    <td className="text-right align-top py-2">{show(value, source)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

export function ProjectDrawer({
  project,
  status,
  nowMs,
  analyticsHref,
}: {
  project: ProjectDetail;
  status: ProjectStatus;
  nowMs: number;
  analyticsHref?: string;
}) {
  const label = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const { issues, tasks, histories } = project;
  const brand = brandForProject(project.slug);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={"Explore " + project.name}
        className={cn(
          accent,
          "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded text-left font-medium hover:underline focus-visible:outline-2",
        )}
        onClick={() => {
          setOpened(true);
          dialog.current?.showModal();
        }}
      >
        {project.name}
        <ChevronRight aria-hidden className="size-4 shrink-0" />
      </button>
      <dialog
        ref={dialog}
        closedby="any"
        aria-labelledby={label}
        onClose={() => setOpened(false)}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl overflow-y-auto overscroll-contain border-l bg-card p-0 text-foreground shadow-xl backdrop:bg-black/50"
      >
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b bg-card px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2
              id={label}
              className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]"
            >
              {project.name}
            </h2>
            <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <Dot status={status.health} />
              {
                {
                  green: "Healthy",
                  yellow: "Needs attention",
                  red: "At risk",
                  unknown: "Health unknown",
                }[status.health]
              }{" "}
              · {project.stage}
            </p>
          </div>
          <button
            type="button"
            className="grid size-10 cursor-pointer place-items-center rounded-lg hover:bg-muted focus-visible:outline-2"
            aria-label="Close project details"
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden className="size-5" />
          </button>
        </header>
        {opened && (
          <div className="space-y-6 p-5 text-sm [overflow-wrap:anywhere]">
            {status.reasons.length > 0 && (
              <p className="text-muted-foreground">{status.reasons.join(" · ")}</p>
            )}
            <section className="space-y-1 rounded-xl border bg-muted/40 p-4">
              <h3 className="font-semibold">Next milestone</h3>
              <p>{project.next_milestone || "No milestone recorded."}</p>
              <p className="text-xs text-muted-foreground">
                {status.outdated ? "Historical assessment" : "Assessment"} ·{" "}
                {stamp(project.updated_at)}
              </p>
            </section>
            {(brand || analyticsHref) && (
              <div className={cn(accent, "flex flex-wrap gap-x-5 gap-y-2 font-medium")}>
                {brand && (
                  <Link
                    href={"/mail?brand=" + encodeURIComponent(brand)}
                    className="hover:underline"
                  >
                    {brand === "axtevi" ? "View Axtevi mail" : "View project mail"} →
                  </Link>
                )}
                {analyticsHref && (
                  <Link href={analyticsHref} className="hover:underline">
                    View site traffic and conversions →
                  </Link>
                )}
              </div>
            )}
            <section>
              <h3 className="font-semibold">Open issues · {issues.length}</h3>
              <ul className="divide-y">
                {issues.map((s) => (
                  <li key={s.id} className="py-2">
                    <Evidence title={s.title} url={s.url} />
                    <p className="mt-1 text-xs text-muted-foreground">
                      <span
                        className={cn(
                          "font-medium capitalize",
                          s.severity === "critical" && "text-bad",
                          s.severity === "warning" && "text-amber-700 dark:text-amber-300",
                        )}
                      >
                        {s.severity}
                      </span>{" "}
                      · {s.source} · Last seen {stamp(s.last_seen)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">Open to-dos · {tasks.length}</h3>
                <Link href="/todo" className={cn(accent, "text-xs hover:underline")}>
                  All to-dos →
                </Link>
              </div>
              <ul className="divide-y">
                {tasks.map((t) => (
                  <li key={t.id} className="py-2">
                    <Evidence title={t.title} url={t.source_url} />
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t.priority.toUpperCase()} · {t.owner === "owner" ? "You" : t.owner} ·{" "}
                      {t.status}
                      {t.due_on && " · Due " + t.due_on}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="font-semibold">Metric history · 90 days</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {histories.length
                  ? "Expand a metric for dated readings and source notes. Trends follow the order of observations."
                  : "No readings in this window."}
              </p>
              {histories.map((s) => (
                <History key={s.key} series={s} nowMs={nowMs} />
              ))}
            </section>
          </div>
        )}
      </dialog>
    </>
  );
}
