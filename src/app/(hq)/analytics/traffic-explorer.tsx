"use client";

import { useState } from "react";
import { useLatestDay } from "./use-latest-day";
import {
  ArrowLeft,
  ChevronRight,
  Clock3,
  Download,
  ExternalLink,
  FileText,
  Layers,
  RotateCcw,
  UserPlus,
  Users,
} from "lucide-react";
import {
  change,
  labels,
  reading,
  trafficCsv,
  type Measure,
  type TrafficDetail,
  type Selection,
  type Totals,
  type Breakdown,
} from "@/lib/traffic-detail";

const panel = "min-w-0 rounded-xl border bg-card p-4 sm:p-5";
const teal = "text-teal-700 dark:text-teal-300";
const active =
  "border-teal-600 bg-teal-500/[0.07] ring-1 ring-inset ring-teal-600 dark:border-teal-400 dark:ring-teal-400";
const icons = {
  visitors: Users,
  engaged: Clock3,
  fresh: UserPlus,
  returning: RotateCcw,
  views: Layers,
};
const hints = {
  visitors: "Distinct browsers",
  engaged: "Visible for 15 seconds",
  fresh: "First observed",
  returning: "Seen previously",
  views: "Includes repeat views",
};
const fmt = (v: number | null, suffix = "") =>
  v === null ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + suffix;
const dayLabel = (d: string, wide = false) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: wide ? "short" : undefined,
    month: "short",
    day: "numeric",
  });
const nameOf = (s: string) =>
  s === "other"
    ? "Other public pages"
    : s === "chatgpt"
      ? "ChatGPT"
      : s === "chatgpt_paid"
        ? "ChatGPT paid"
        : s.startsWith("/")
          ? s
          : s.charAt(0).toUpperCase() + s.slice(1).replaceAll("_", " ");
const share = (n: number, total: number) =>
  total && total >= n ? fmt((n * 100) / total, "%") : "—";

function Comparison({ detail, field }: { detail: TrafficDetail; field: Measure }) {
  if (detail.live) {
    const yesterday = reading(detail.daily[detail.daily.length - 2].values, { field });
    if (yesterday !== null) return <span>Yesterday · {fmt(yesterday)}</span>;
  }
  const delta = change(detail, field);
  if (!delta) return <span>{hints[field]}</span>;
  const { difference, percent } = delta;
  return (
    <span className={difference > 0 ? teal : ""} title={"Previous period · " + fmt(delta.previous)}>
      {difference > 0 ? "+" : ""}
      {percent === null ? fmt(difference) : fmt(percent, "%")} vs prior{" "}
      {detail.span === 1 ? "day" : "7 days"}
    </span>
  );
}

function Ranked({
  dimension,
  values,
  selection,
  choose,
}: {
  dimension: Breakdown;
  values: Totals;
  selection: Selection;
  choose: (s: Selection) => void;
}) {
  const paths = dimension === "paths",
    rows = values[dimension];
  return (
    <section className={panel}>
      <h3 className="text-lg font-semibold tracking-tight">
        {paths ? "Most visited pages" : "Traffic sources"}
      </h3>
      <div className="mt-3 grid grid-cols-[1fr_3.5rem_4.5rem_1rem] gap-1 border-b pb-2 text-right text-xs text-muted-foreground">
        <span className="text-left">{paths ? "Page" : "Source"}</span>
        <span>Views</span>
        <span>Share</span>
      </div>
      {!rows.length && (
        <p className="my-4 text-sm text-muted-foreground">No breakdown reported for this period.</p>
      )}
      <ol className="max-h-72 overflow-y-auto">
        {rows.map(([key, n], i) => {
          const chosen =
            "name" in selection && selection.field === dimension && selection.name === key;
          return (
            <li key={key}>
              <button
                onClick={() =>
                  choose(chosen ? { field: "views" } : { field: dimension, name: key })
                }
                aria-pressed={chosen}
                className={
                  "grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_3.5rem_4.5rem_1rem] items-center gap-1 rounded-md py-2.5 text-right text-sm tabular-nums hover:bg-muted focus-visible:outline-offset-[-2px] " +
                  (chosen ? "bg-teal-500/10 " + teal : "")
                }
              >
                <span className="flex items-center gap-2 text-left">
                  <span className="w-4 shrink-0 text-xs text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    {nameOf(key)}
                  </span>
                  <span className="hidden h-1.5 w-1/3 shrink-0 overflow-hidden rounded-sm bg-muted sm:block lg:hidden xl:block">
                    <span
                      className="block h-full rounded-sm bg-teal-600 dark:bg-teal-400"
                      style={{ width: Math.min(100, (n * 100) / Math.max(1, values.views)) + "%" }}
                    />
                  </span>
                </span>
                <strong>{fmt(n)}</strong>
                <span className="text-muted-foreground">{share(n, values.views)}</span>
                <ChevronRight size={15} aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Conversions({ values: v }: { values: Totals }) {
  const hits = (n: number) => fmt(v.observed ? n : null);
  return (
    <section className={panel}>
      <h3 className="text-lg font-semibold tracking-tight">Reader conversions</h3>
      <dl className="mt-2 text-sm">
        {[
          ["Newsletter clicks", hits(v.newsletter)],
          ["Confirmed signups", fmt(v.subs)],
          ["Signups / visitors", fmt(v.signupRate, "%")],
          ["Amazon & Lulu clicks", hits(v.books)],
          ["Confirmed book orders", fmt(v.orders)],
          ["Orders / visitors", fmt(v.orderRate, "%")],
          ["Net revenue / 1,000 visitors", v.rpm === null ? "—" : "$" + v.rpm.toFixed(2)],
        ].map(([key, value]) => (
          <div key={key} className="flex justify-between gap-2 border-b py-1.5 last:border-0">
            <dt>{key}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Clicks measure interest. Rates require daily visitor and outcome coverage. A dash means
        insufficient data.
      </p>
    </section>
  );
}

export function TrafficExplorer({ detail, site }: { detail: TrafficDetail; site: string }) {
  const [selection, select] = useState<Selection>({ field: "visitors" });
  const [drill, setDrill] = useState<string | null>(null);
  const { daily, span, end, live, totals } = detail;
  const point = daily.find((p) => p.day === drill) ?? daily[daily.length - 1];
  const current = point.values;
  const breakdown = drill ? current : totals;
  const series = daily.map((d) => ({ ...d, value: reading(d.values, selection) }));
  const max = Math.max(1, ...series.map((p) => p.value ?? 0));
  const missing = series.filter((s) => s.value === null).length;
  const isRank = "name" in selection;
  const label = isRank ? nameOf(selection.name) + " · Pageviews" : labels[selection.field];
  const dense = daily.length > 7;
  const chartRef = useLatestDay(end, daily.length);
  const leading = series.findIndex((p) => p.value !== null);
  const emptySpan = leading === -1 ? series.length : leading;
  const title = drill
    ? dayLabel(point.day, true)
    : span === 1
      ? dayLabel(end, true)
      : dayLabel(detail.start) + " – " + dayLabel(end);
  const choose = (s: Selection) => {
    select(s);
    if ("name" in s) document.getElementById("daily-traffic")?.scrollIntoView({ block: "nearest" });
  };
  return (
    <>
      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5"
        aria-label="Traffic measures"
      >
        {(Object.keys(labels) as Measure[]).map((field) => {
          const Icon = icons[field],
            on = selection.field === field;
          return (
            <button
              aria-pressed={on}
              title={hints[field]}
              key={field}
              onClick={() => choose({ field })}
              className={
                "flex min-w-0 cursor-pointer gap-3 rounded-xl border p-3 text-left transition-colors last:max-sm:col-span-2 sm:p-4 xl:gap-4 xl:p-5 " +
                (on ? active : "bg-card hover:border-teal-600/70 hover:bg-muted/60")
              }
            >
              <Icon
                aria-hidden
                strokeWidth={1.6}
                className={
                  "mt-1 hidden size-7 shrink-0 xl:block " + (on ? teal : "text-muted-foreground")
                }
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{labels[field]}</span>
                <strong className="my-1 block text-2xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-3xl">
                  {fmt(reading(totals, { field }))}
                </strong>
                <span className="block text-xs text-muted-foreground">
                  <Comparison detail={detail} field={field} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div
        className="grid grid-cols-1 scroll-mt-28 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(330px,1fr)]"
        id="daily-traffic"
      >
        <section className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 aria-live="polite" className="break-all text-lg font-semibold tracking-tight">
                {label}
              </h3>
              <p className="text-xs text-muted-foreground">
                {daily.length} days ending {dayLabel(end)} ET {live ? "· Today in progress" : ""}
                {missing > 0 ? " · " + missing + " without readings" : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {isRank && (
                <button
                  className={"flex cursor-pointer items-center gap-1 p-2 " + teal}
                  onClick={() => select({ field: "views" })}
                >
                  <ArrowLeft size={14} />
                  All pages &amp; sources
                </button>
              )}
              <a
                className="inline-flex items-center gap-2 rounded-md border px-3 py-2 font-medium hover:bg-muted"
                title="Export daily traffic and confirmed outcomes"
                download={site + "-traffic-" + daily[0].day + "-" + end + ".csv"}
                href={"data:text/csv;charset=utf-8," + encodeURIComponent(trafficCsv(detail))}
              >
                <Download size={14} aria-hidden />
                Daily CSV
              </a>
            </div>
          </div>
          <div
            ref={chartRef}
            className="mt-4 flex overflow-x-auto pb-1"
            role="group"
            aria-label="Choose a date for traffic details"
          >
            <div
              className={
                "relative flex flex-1 items-stretch gap-1 pt-6 " +
                (dense ? "min-w-[760px]" : "min-w-[275px] sm:gap-2")
              }
            >
              <div
                className="pointer-events-none absolute inset-x-0 top-6 bottom-8 flex flex-col justify-between"
                aria-hidden
              >
                {[0, 1, 2, 3, 4].map((n) => (
                  <div className="border-t border-dashed" key={n} />
                ))}
              </div>
              {emptySpan >= 4 && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute top-6 bottom-8 left-0 grid place-content-center rounded-md bg-muted/40 text-center text-xs text-muted-foreground"
                  style={{ width: (emptySpan / series.length) * 100 + "%" }}
                >
                  <span>No readings</span>
                  <span className="mt-1">
                    {dayLabel(series[0].day)} – {dayLabel(series[emptySpan - 1].day)}
                  </span>
                </div>
              )}
              {series.map(({ day, value }) => {
                const chosen = point.day === day;
                const description =
                  dayLabel(day, true) +
                  " · " +
                  (value === null ? "No reading" : fmt(value)) +
                  " · " +
                  label;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setDrill(day)}
                    aria-pressed={chosen}
                    title={description}
                    aria-label={description}
                    className="group relative flex min-w-0 flex-1 cursor-pointer flex-col items-center rounded-md outline-offset-[-2px] hover:bg-teal-500/5"
                  >
                    <span className="relative flex h-[clamp(9rem,11vw,16rem)] w-full items-end justify-center">
                      <span
                        style={{ height: ((value ?? 0) / max) * 100 + "%" }}
                        className={
                          "relative w-4/5 max-w-[clamp(6.5rem,8vw,12rem)] rounded-t-md transition-colors group-hover:bg-teal-500 " +
                          (value === null
                            ? ""
                            : chosen
                              ? "bg-teal-700 dark:bg-teal-200"
                              : "bg-teal-600 dark:bg-teal-500") +
                          (value ? " min-h-0.5" : "")
                        }
                      >
                        <span
                          className={
                            "absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium tabular-nums " +
                            (dense && value !== null
                              ? "hidden group-focus-visible:block group-hover:block "
                              : "") +
                            (chosen ? teal : "text-muted-foreground")
                          }
                        >
                          {fmt(value)}
                        </span>
                      </span>
                    </span>
                    <span
                      className={
                        "mt-1 flex h-7 w-full items-center justify-center rounded-md text-xs " +
                        (chosen ? "bg-teal-500/10 font-semibold " + teal : "text-muted-foreground")
                      }
                    >
                      {dense ? (
                        day.slice(-2)
                      ) : (
                        <>
                          <span className="sm:hidden">{day.slice(-2)}</span>
                          <span className="hidden sm:inline">{dayLabel(day)}</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {dense ? "Scroll for earlier dates. " : ""}Select a date for pages, sources and
            conversions. Daily visitors can overlap.
          </p>
        </section>
        <aside className={panel} aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">Selected day</h3>
            <span className="text-sm text-muted-foreground">{dayLabel(point.day, true)}</span>
          </div>
          <div className={"mt-2 flex justify-between gap-2 text-sm " + teal}>
            <span className="break-all">{label}</span>
            <strong>{fmt(reading(current, selection))}</strong>
          </div>
          {(["paths", "channels"] as const).map((key) => {
            const top = current[key][0],
              Icon = key === "paths" ? FileText : ExternalLink;
            return (
              <div
                key={key}
                className="mt-3 flex items-start justify-between gap-3 border-t pt-3 text-sm"
              >
                <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
                  <Icon aria-hidden size={16} />
                  {key === "paths" ? "Top page" : "Top source"}
                </span>
                {top ? (
                  <button
                    onClick={() => choose({ field: key, name: top[0] })}
                    className="min-w-0 cursor-pointer text-right font-medium break-all hover:underline"
                  >
                    {nameOf(top[0])}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {fmt(top[1])} views · {share(top[1], current.views)}
                    </span>
                  </button>
                ) : (
                  <span>—</span>
                )}
              </div>
            );
          })}
          <dl className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {[
              ["Visitors", fmt(reading(current, { field: "visitors" }))],
              ["Views", fmt(reading(current, { field: "views" }))],
              [
                "Engagement",
                current.visitors && current.observed
                  ? share(current.engaged, current.visitors)
                  : "—",
              ],
            ].map(([key, n]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd className="mt-1 text-base font-semibold text-foreground tabular-nums sm:text-xl">
                  {n}
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p aria-live="polite" className="font-medium">
          {drill ? "Day breakdown" : "Period breakdown"} · {title} ET
        </p>
        {drill ? (
          <button
            onClick={() => setDrill(null)}
            className={"flex cursor-pointer items-center gap-1 " + teal}
          >
            <RotateCcw size={14} />
            Back to {live ? "today" : span === 1 ? "yesterday" : "full period"}
          </button>
        ) : (
          <span className="text-xs text-muted-foreground">
            Select a page or source to chart its daily views.
          </span>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Ranked dimension="channels" values={breakdown} selection={selection} choose={choose} />
        <Ranked dimension="paths" values={breakdown} selection={selection} choose={choose} />
        <Conversions values={breakdown} />
      </div>
    </>
  );
}
