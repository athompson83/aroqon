"use client";

import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChartNoAxesColumn,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { useLatestDay } from "./use-latest-day";
import { useEffect, useRef, useState } from "react";
import type { z } from "zod";

import { properties } from "@/lib/human";
import { bySource, daysBefore, rankedProjects, type Project } from "@/lib/infrastructure";
import type { reach } from "@/lib/reach";
import { cn } from "@/lib/utils";

type Props = Pick<z.infer<typeof reach>, "web" | "trend" | "events" | "today"> & {
  days: number;
  site: string;
  live: boolean;
  excluded: number;
};
const panel = "min-w-0 rounded-xl border bg-card p-4 sm:p-5";
const accent = "text-teal-700 dark:text-teal-300";
const note = "text-sm text-muted-foreground";
const fmt = (n: number) => n.toLocaleString("en-US");
const crawlers = [
  ["google", "Google"],
  ["openai", "OpenAI"],
  ["bing", "Bing"],
  ["perplexity", "Perplexity"],
] as const;
const columns = [
  ["site", "Project"],
  ["requests", "Total"],
  ["home", "Home"],
  ...crawlers,
  ["days", "Days"],
] as const;
const activity = [
  ["view", "Page loads"],
  ["engaged", "15s visible"],
  ["amazon", "Amazon clicks"],
  ["lulu", "Lulu clicks"],
  ["pricing", "Pricing clicks"],
  ["study", "Study clicks"],
  ["quiz_start", "Quiz starts"],
  ["quiz_complete", "Quiz completions"],
  ["referral_click", "Companion link clicks"],
  ["download", "File clicks"],
  ["signup", "Signup clicks"],
  ["play", "Plays"],
  ["listen60", "60s listens"],
];

function LiveActivity({
  events,
  today,
  days,
  scoped = false,
}: Pick<Props, "events" | "today" | "days"> & { scoped?: boolean }) {
  const groups = bySource(events);
  const kinds = activity.filter(
    ([kind]) => kind === "view" || kind === "engaged" || events.some((e) => e.kind === kind),
  );
  return (
    <>
      <h3 className="font-semibold">Live site activity</h3>
      <p className={note}>
        {days === 1 ? "Today" : days + " days including today"} · {today} ET in progress. Only
        instrumented pages report events. Clicks measure interest. Confirm orders and signups with
        the publisher.
      </p>
      {!groups.length ? (
        <p className="mt-4 text-sm">No eligible activity reported for this period.</p>
      ) : (
        <div className="mt-3 max-h-72 overflow-auto">
          <table className="w-full whitespace-nowrap text-right text-sm tabular-nums [&_td]:p-2 [&_th]:p-2">
            <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="text-left">
                  {scoped ? "Source" : "Site / source"}
                </th>
                {kinds.map(([k, label]) => (
                  <th key={k} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.site + "/" + g.channel} className="border-t hover:bg-muted/50">
                  <th scope="row" className="text-left font-medium">
                    {!scoped && g.site + " / "}
                    {g.channel}
                  </th>
                  {kinds.map(([k]) => (
                    <td key={k}>{fmt(g.hits.get(k) ?? 0)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function DailyRequests({ today, trend, days }: Pick<Props, "today" | "trend" | "days">) {
  const dates = daysBefore(today, days, trend);
  const chartRef = useLatestDay(today, days);
  const [picked, setPicked] = useState("");
  const focus =
    dates.find((d) => d.day === picked) ??
    dates.findLast((d) => d.reading) ??
    dates[dates.length - 1];
  const max = Math.max(1, ...trend.map((d) => d.requests));
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="font-semibold">Daily requests · all projects</h3>
        <p aria-live="polite" className="text-xs tabular-nums">
          {focus.day} ·{" "}
          {focus.reading
            ? fmt(focus.reading.requests) + " total · " + fmt(focus.reading.home) + " home"
            : "Missing report"}
        </p>
      </div>
      <div ref={chartRef} className="mt-3 overflow-x-auto">
        <div
          className="flex h-[clamp(7rem,8vw,12rem)] gap-1"
          style={{ minWidth: dates.length * 28 }}
        >
          {dates.map(({ day, reading }) => (
            <button
              key={day}
              type="button"
              aria-pressed={day === focus.day}
              aria-label={
                day +
                " · " +
                (reading
                  ? fmt(reading.requests) + " requests, " + fmt(reading.home) + " home requests"
                  : "Missing report")
              }
              onClick={() => setPicked(day)}
              className="group flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-1 rounded-md px-0.5 pt-1 text-xs tabular-nums hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 aria-pressed:bg-teal-500/10"
            >
              <span className="flex w-full max-w-[clamp(4rem,6vw,9rem)] flex-1 items-end justify-center border-b">
                {reading ? (
                  <span
                    className={cn(
                      "w-full rounded-t bg-teal-600/70 group-hover:bg-teal-500",
                      day === focus.day && "bg-teal-600 dark:bg-teal-300",
                    )}
                    style={{ height: (reading.requests / max) * 100 + "%" }}
                  />
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </span>
              <span
                className={cn(
                  "pb-1 text-muted-foreground",
                  day === focus.day && [accent, "font-semibold"],
                )}
              >
                {day.slice(-2)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function ProjectDetail({
  project,
  all,
  events,
  days,
  today,
}: Pick<Props, "events" | "days" | "today"> & { project: Project; all: number }) {
  const count = crawlers.reduce((sum, [k]) => sum + project[k], 0);
  return (
    <>
      <h2 className="break-all text-xl font-semibold" id="request-project">
        {project.site}
      </h2>
      <p className={note}>
        Through {project.latest} · {project.days}/{days} days reported · Eastern
      </p>
      {project.days < days && (
        <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
          Partial coverage. Missing days are excluded.
        </p>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-muted/50 p-4 sm:grid-cols-3">
        {[
          ["Requests", fmt(project.requests)],
          [
            "Share of reported requests",
            all ? ((100 * project.requests) / all).toFixed(1) + "%" : "—",
          ],
          ["Home requests", fmt(project.home)],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="text-xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-5 font-semibold">Tracked crawler requests · {fmt(count)}</h3>
      <div className="mt-2 space-y-2">
        {crawlers.map(([key, label]) => (
          <div key={key} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-sm">
            <span>{label}</span>
            <div className="h-2 rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-teal-500"
                style={{ width: (100 * project[key]) / Math.max(1, count) + "%" }}
              />
            </div>
            <span className="min-w-12 text-right tabular-nums">{fmt(project[key])}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Bars show each crawler’s share of the four tracked crawlers. The request window excludes
        today.
      </p>
      <div className="mt-5 border-t pt-4">
        <LiveActivity
          events={events.filter((e) => e.site === project.site)}
          days={days}
          today={today}
          scoped
        />
      </div>
      {Object.hasOwn(properties, project.site) && (
        <Link
          className={cn(
            "mt-4 inline-flex items-center gap-1 text-sm font-semibold hover:underline",
            accent,
          )}
          onClick={(e) => e.currentTarget.closest("dialog")?.close()}
          href={"/analytics?days=" + days + "&site=" + project.site + "#human"}
        >
          View Human Traffic · {days === 1 ? "Yesterday" : days + " complete days"}{" "}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </>
  );
}

export function Infrastructure({ web, trend, events, days, site, live, excluded, today }: Props) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: keyof Project; asc: boolean }>({
    key: "requests",
    asc: false,
  });
  const [selected, setSelected] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) dialog.current?.showModal();
  }, [selected]);
  useEffect(() => {
    list.current?.scrollTo({ top: 0 });
  }, [query, sort, days]);
  const filtered = rankedProjects(web, query, sort.key, sort.asc);
  const project = web.find((p) => p.site === selected);
  const sum = (key: "home" | "requests" | "google" | "openai") =>
    web.reduce((total, r) => total + r[key], 0);
  const dates = daysBefore(today, days, trend);
  const partial = web.filter((p) => p.days < days).length;
  const active = new Set(events.map((e) => e.site));
  return (
    <section
      id="infrastructure"
      aria-labelledby="infra-title"
      className="grid grid-cols-1 scroll-mt-28 gap-4 min-[136rem]:grid-cols-2"
    >
      <div className="col-span-full flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="infra-title" className="text-xl font-semibold tracking-tight">
            Infrastructure &amp; crawler traffic
          </h2>
          <p className={note}>
            {days > 1 && dates[0].day + " – "}
            {dates[days - 1].day} · Eastern · {trend.length}/{days} days reported
          </p>
        </div>
        <nav aria-label="Request reporting window" className="flex gap-1 rounded-lg border p-1">
          {[1, 7, 28].map((n) => (
            <Link
              key={n}
              aria-current={n === days ? "page" : undefined}
              href={
                "/analytics?days=" +
                n +
                "&site=" +
                encodeURIComponent(site) +
                (live ? "&live=1" : "") +
                "#infrastructure"
              }
              className={cn(
                "rounded-md px-3 py-1.5 text-sm hover:bg-muted",
                n === days &&
                  "bg-teal-700 text-white hover:bg-teal-700 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-300",
              )}
            >
              {n === 1 ? "Yesterday" : n + " days"}
            </Link>
          ))}
        </nav>
      </div>
      {(trend.length < days || partial > 0) && (
        <p className="col-span-full text-sm text-amber-700 dark:text-amber-300">
          Partial coverage.{" "}
          {partial > 0 &&
            partial +
              (partial === 1
                ? " project has incomplete reports. "
                : " projects have incomplete reports. ")}
          Missing days are excluded.
        </p>
      )}
      <div className="col-span-full grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <dl className="grid grid-cols-2 gap-3">
          {(
            [
              ["All requests", "requests"],
              ["Home requests", "home"],
              ["Googlebot", "google"],
              ["OAI-SearchBot", "openai"],
            ] as const
          ).map(([label, k]) => (
            <div className="rounded-xl border bg-card px-4 py-3" key={k}>
              <dt className={note}>{label}</dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-2xl">
                {web.length ? fmt(sum(k)) : "—"}
              </dd>
            </div>
          ))}
        </dl>
        <DailyRequests today={today} trend={trend} days={days} />
      </div>
      <div className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="inline-flex flex-wrap items-center gap-2 font-semibold">
            <ChartNoAxesColumn aria-hidden className={cn("size-5", accent)} />
            Sites &amp; search crawlers{" "}
            <span className={note} aria-live="polite">
              {filtered.length}/{web.length}
            </span>
          </h3>
          <label className="flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm max-sm:w-full">
            <Search aria-hidden className="size-4 text-muted-foreground" />
            <input
              type="search"
              aria-label="Search projects"
              placeholder="Search projects"
              className="min-w-0 flex-1 bg-transparent"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        <p className={cn(note, "mt-2")}>
          Requests include bots, assets and APIs. Home counts exclude identified bots. Select a
          project for crawler and activity details.
        </p>
        <div ref={list} className="mt-3 max-h-96 overflow-auto">
          <table className="w-full whitespace-nowrap text-right text-sm tabular-nums [&_td]:px-2 [&_td]:py-2">
            <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
              <tr>
                {columns.map(([key, label]) => {
                  const Icon = key !== sort.key ? ArrowUpDown : sort.asc ? ArrowUp : ArrowDown;
                  return (
                    <th
                      scope="col"
                      key={key}
                      aria-sort={
                        key === sort.key ? (sort.asc ? "ascending" : "descending") : undefined
                      }
                      className={cn("border-b", key === "site" && "text-left")}
                    >
                      <button
                        type="button"
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 px-2 py-3 hover:text-foreground",
                          key === sort.key && accent,
                        )}
                        onClick={() =>
                          setSort({ key, asc: key === sort.key ? !sort.asc : key === "site" })
                        }
                      >
                        {label}
                        <Icon aria-hidden className="size-3" />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.site} className="border-b last:border-0 hover:bg-muted/50">
                  <th scope="row" className="text-left font-medium">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1 px-2 py-3 hover:underline",
                        accent,
                      )}
                      onClick={() => setSelected(p.site)}
                    >
                      {p.site}
                      <ChevronRight className="size-4" aria-hidden />
                    </button>
                    {active.has(p.site) && (
                      <span className="text-xs text-muted-foreground">Live events</span>
                    )}
                  </th>
                  {columns.map(
                    ([key]) =>
                      key !== "site" && (
                        <td
                          key={key}
                          className={cn(
                            key === "days" && p.days < days && "text-amber-700 dark:text-amber-300",
                          )}
                        >
                          {fmt(p[key])}
                          {key === "days" && "/" + days}
                        </td>
                      ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <p className="mt-4 text-sm">
            {web.length ? "No projects match your search." : "Awaiting request reports."}
          </p>
        )}
      </div>
      <dialog
        ref={dialog}
        onClose={() => setSelected("")}
        aria-labelledby="request-project"
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(42rem,94vw)] overflow-y-auto overscroll-contain rounded-xl border bg-card p-5 text-foreground shadow-xl backdrop:bg-black/60"
      >
        <button
          type="button"
          className="float-right ml-2 cursor-pointer rounded-lg border p-2 hover:bg-muted"
          aria-label="Close project details"
          onClick={() => dialog.current?.close()}
        >
          <X aria-hidden className="size-4" />
        </button>
        {project ? (
          <ProjectDetail
            project={project}
            all={sum("requests")}
            events={events}
            days={days}
            today={today}
          />
        ) : (
          <h2 id="request-project">No report available for this project.</h2>
        )}
      </dialog>
      <section id="site-activity" className={panel + " scroll-mt-24"}>
        <LiveActivity events={events} today={today} days={days} />
        {excluded > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Verified automated events excluded across all sites · {fmt(excluded)}
          </p>
        )}
      </section>
    </section>
  );
}
