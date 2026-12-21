"use client";

import { useState } from "react";
import {
  Camera,
  ChevronRight,
  Clock3,
  CirclePlay,
  Globe,
  Layers,
  Music2,
  Search,
  ThumbsUp,
} from "lucide-react";
import {
  breakdown,
  displayName,
  platforms,
  ranked,
  readingValue,
  type Reading,
} from "@/lib/metricool";

const icons = new Map([
  ["Website", Globe],
  ["Instagram", Camera],
  ["TikTok", Music2],
  ["Facebook", ThumbsUp],
  ["YouTube", CirclePlay],
]);
const accent = "text-teal-700 dark:text-teal-300";
const control = "h-10 min-w-0 max-w-full rounded-lg border bg-card px-3 text-sm";
const muted = "text-sm text-muted-foreground";
type Channel = ReturnType<typeof platforms>[number];

export function Metricool({ rows }: { rows: Reading[] }) {
  const channels = platforms(rows);
  const [selected, setSelected] = useState("");
  const channel = channels.find((c) => c.name === selected) ?? channels[0];
  if (!channel) return null;
  return (
    <section
      id="metricool"
      aria-labelledby="metricool-title"
      className="min-w-0 scroll-mt-28 rounded-xl border bg-card p-5 shadow-sm"
    >
      <h2 id="metricool-title" className="text-xl font-semibold tracking-tight">
        Metricool · The Resuscitationist
      </h2>
      <p className={muted}>
        Latest reading for each metric · Eastern dates. Platforms may report on different days.
      </p>
      <div
        role="group"
        aria-label="Metricool platform"
        className="my-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6"
      >
        {channels.map((c) => {
          const Icon = icons.get(c.name) ?? Layers;
          const active = c.name === channel.name;
          const postRows = c.groups.get("Posts");
          const headline = c.headline;
          return (
            <button
              type="button"
              key={c.name}
              aria-pressed={active}
              onClick={() => setSelected(c.name)}
              className={
                "flex min-w-0 cursor-pointer flex-col items-start rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 " +
                (active ? "border-teal-500 bg-teal-500/10 ring-1 ring-teal-500" : "hover:bg-muted")
              }
            >
              <span
                className={
                  "flex items-center gap-2 text-sm font-semibold [overflow-wrap:anywhere] " +
                  (active ? accent : "")
                }
              >
                <Icon aria-hidden size={17} className="shrink-0" />
                {c.name}
                {c.lag && (
                  <span title="Recent performance pending">
                    <Clock3 aria-hidden size={14} className="text-amber-700 dark:text-amber-300" />
                    <span className="sr-only">Recent performance pending</span>
                  </span>
                )}
              </span>
              {headline ? (
                <>
                  <strong className="mt-2 block text-xl tabular-nums [overflow-wrap:anywhere]">
                    {readingValue(headline)}
                  </strong>
                  <span className="block text-xs text-muted-foreground">
                    {headline.label} · {headline.day.slice(5).replace("-", "/")}
                  </span>
                </>
              ) : c.lag ? (
                <span className={"mt-2 " + muted}>Pending</span>
              ) : (
                <>
                  <strong className="mt-2 block text-xl tabular-nums">
                    {postRows ? breakdown("Posts", postRows).byItem.size : c.categories.length}
                  </strong>
                  <span className="block text-xs text-muted-foreground">
                    {postRows ? "Posts reported" : "Categories"}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
      <Platform key={channel.name} channel={channel} />
    </section>
  );
}

function Platform({ channel }: { channel: Channel }) {
  const [selected, setSelected] = useState(channel.initial);
  const category = channel.groups.has(selected) ? selected : channel.initial;
  return (
    <>
      {channel.lag && (
        <p
          className="mb-4 rounded-lg border border-amber-500/50 bg-amber-500/5 px-3 py-2 text-sm"
          role="status"
        >
          {channel.name} performance is pending. Account totals may show provisional zeros for{" "}
          {channel.lag} days.
          {channel.name === "YouTube" &&
            channel.groups.has("Performance") &&
            " Performance shows the latest confirmed readings."}
        </p>
      )}
      {channel.name === "Website" && (
        <p className={"mb-3 " + muted}>
          Metricool tracks website visits separately from server requests and HQ visitor estimates.
        </p>
      )}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(13rem,1fr)_minmax(0,4fr)]">
        <div
          role="group"
          aria-label={channel.name + " categories"}
          className="flex flex-wrap gap-1 lg:flex-col"
        >
          {channel.categories.map((name) => {
            const active = name === category;
            const entries = channel.groups.get(name)!;
            const count = breakdown(name, entries).byItem.size;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(name)}
                className={
                  "flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 text-left text-sm focus-visible:outline-2 " +
                  (active ? "bg-teal-500/10 font-semibold " + accent : "hover:bg-muted")
                }
              >
                <span className="[overflow-wrap:anywhere]">
                  {channel.lag && name === "Account totals" ? "Provisional account totals" : name}
                </span>
                <span className="text-xs tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
        <Readings
          key={category}
          category={category}
          channel={channel.name}
          rows={channel.groups.get(category)!}
        />
      </div>
    </>
  );
}

function Readings({
  category,
  channel,
  rows,
}: {
  category: string;
  channel: string;
  rows: Reading[];
}) {
  const data = breakdown(category, rows);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState(data.initial);
  const [sort, setSort] = useState(data.comparable ? "high" : "name");
  const metric = data.options.includes(chosen) ? chosen : data.initial;
  const results = ranked(data, metric, query, sort);
  const max = results.reduce((n, r) => Math.max(n, r.reading?.value ?? 0), 0);
  const label = channel + " · " + category;
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-44">
          <Search size={16} aria-hidden className="absolute top-3 left-3 text-muted-foreground" />
          <input
            aria-label={"Search " + label}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={"Search " + category.toLowerCase()}
            className={control + " w-full pl-9"}
          />
        </label>
        {data.grouped && (
          <select
            aria-label="Rank by metric"
            value={metric}
            onChange={(e) => setChosen(e.target.value)}
            className={control}
          >
            {data.options.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        )}
        <select
          aria-label="Sort results"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className={control}
        >
          <option value="high">Highest first</option>
          <option value="low">Lowest first</option>
          <option value="name">Name A–Z</option>
          <option value="recent">Newest first</option>
        </select>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <h3 className="text-sm font-semibold">{label}</h3>
        <span role="status" className={muted}>
          {results.length} of {data.byItem.size}
          {data.grouped ? " · Expand for all metrics" : ""}
        </span>
      </div>
      {!results.length && (
        <p className="py-5 text-sm">
          No matches.{" "}
          <button type="button" onClick={() => setQuery("")} className="cursor-pointer underline">
            Clear search
          </button>
        </p>
      )}
      <div
        role="region"
        aria-label={label + " readings"}
        tabIndex={0}
        className="max-h-96 overflow-auto focus-visible:outline-2"
        key={JSON.stringify([sort, metric, query])}
      >
        {results.map(({ name, reading, values }) => {
          const line = (
            <>
              {data.grouped && (
                <ChevronRight
                  aria-hidden
                  size={16}
                  className={"shrink-0 group-open:rotate-90 " + accent}
                />
              )}
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {displayName(category, name)}
              </span>
              {data.comparable && max > 0 && (
                <span
                  aria-hidden
                  className="hidden h-2 w-1/4 overflow-hidden rounded-sm bg-muted sm:block"
                >
                  {reading && (
                    <span
                      className="block h-full bg-teal-500"
                      style={{ width: Math.max(0, reading.value / max) * 100 + "%" }}
                    />
                  )}
                </span>
              )}
              <span className="text-right sm:w-48 sm:shrink-0">
                <strong
                  className="font-semibold"
                  title={reading ? "Reported value · " + reading.value : undefined}
                >
                  {data.grouped && <span className="sr-only">{metric} </span>}
                  {reading ? readingValue(reading) : "—"}
                </strong>
                <span className="block text-xs text-muted-foreground sm:ml-5 sm:inline-block sm:w-20">
                  {reading?.day}
                </span>
              </span>
            </>
          );
          const style = "flex min-h-11 items-center gap-2 px-1 py-2 text-sm tabular-nums sm:gap-4";
          return data.grouped ? (
            <details key={name} className="group border-b last:border-0 open:bg-muted/40">
              <summary
                className={
                  style +
                  " cursor-pointer list-none hover:bg-muted focus-visible:outline-offset-[-2px]"
                }
              >
                {line}
              </summary>
              <dl className="grid grid-cols-2 gap-3 px-5 pt-1 pb-4 sm:grid-cols-3 xl:grid-cols-4">
                {[...values].map(([key, r]) => (
                  <div key={key}>
                    <dt className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {key}
                    </dt>
                    <dd className="text-sm font-semibold tabular-nums">
                      {readingValue(r)}{" "}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {r.day}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          ) : (
            <div className={style + " border-b last:border-0 hover:bg-muted/40"} key={name}>
              {line}
            </div>
          );
        })}
      </div>
      {results.some((r) => !r.reading) && (
        <p className="mt-2 text-xs text-muted-foreground">
          A dash means the platform did not report this metric for that item.
        </p>
      )}
    </div>
  );
}
