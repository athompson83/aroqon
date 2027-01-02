"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, BookOpen, Headphones, Mail, Search, ShoppingBag } from "lucide-react";
import type { Reading } from "@/lib/metricool";
import { cn } from "@/lib/utils";

const spotlights = [
  ["KDP", "Estimated royalties USD this month", BookOpen],
  ["Lulu", "Unpaid revenue USD", ShoppingBag],
  ["Newsletter", "Active subscribers", Mail],
  ["Hotwash · Audio", "Downloads · lifetime", Headphones],
] as const;
const links = [
  ["KDP", "https://kdpreports.amazon.com/"],
  ["Lulu", "https://www.lulu.com/account/sales-payments"],
  ["Search Console", "https://search.google.com/search-console"],
  ["Hotwash", "https://www.theresuscitationist.com/podcasts/"],
];
function amount(r: Reading) {
  if (r.label.includes("USD"))
    return r.value.toLocaleString("en-US", { style: "currency", currency: "USD" });
  if (r.label.includes("(1=yes)") && [0, 1].includes(r.value))
    return r.value === 1 ? "Verified" : "Unverified";
  return (
    r.value.toLocaleString("en-US", { maximumFractionDigits: 6 }) +
    (r.label.includes("(%)") ? "%" : "")
  );
}

export function Publishers({ rows, today }: { rows: Reading[]; today: string }) {
  const [source, setSource] = useState("");
  const [query, search] = useState("");
  const sources = [...new Set(rows.map((r) => r.source))].sort((a, b) => a.localeCompare(b, "en"));
  const term = query.trim().toLowerCase();
  const items = rows.filter(
    (r) =>
      (!source || r.source === source) &&
      [r.source, r.day, r.label].join(" ").toLowerCase().includes(term),
  );
  const clear = () => {
    search("");
    setSource("");
  };
  return (
    <section id="publishers" aria-labelledby="publisher-title" className="scroll-mt-28 space-y-4">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h2 id="publisher-title" className="text-xl font-semibold tracking-tight">
            Latest publisher &amp; platform reports
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Select a source for its latest readings. Reporting periods vary by metric.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm text-teal-700 dark:text-teal-300">
          {links.map(([label, href]) => (
            <a
              key={label}
              className="inline-flex items-center gap-1 hover:underline"
              href={href}
              rel="noopener noreferrer"
              target="_blank"
            >
              {label}
              <ArrowUpRight size={14} aria-hidden />
            </a>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {spotlights.map(([name, label, Icon]) => {
          const item = rows.find((r) => r.source === name && r.label === label);
          if (!item) return null;
          const goal =
            name === "Newsletter" &&
            rows.find(
              (r) =>
                r.source === name &&
                r.label === "Free plan goal" &&
                r.day === item.day &&
                r.value > 0,
            );
          return (
            <button
              type="button"
              key={name}
              aria-pressed={source === name}
              className={cn(
                "cursor-pointer rounded-xl border bg-card p-4 text-left hover:border-teal-500",
                source === name && "border-teal-600 bg-teal-500/10 dark:border-teal-400",
              )}
              onClick={() => {
                search("");
                setSource(name === source ? "" : name);
              }}
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                <Icon size={17} aria-hidden className="text-teal-700 dark:text-teal-300" />
                {name}
                <span className="ml-auto text-xs text-muted-foreground">{item.day}</span>
              </span>
              <strong className="mt-2 block text-2xl font-semibold tabular-nums">
                {amount(item)}
                {goal && <span className="text-base text-muted-foreground"> / {amount(goal)}</span>}
              </strong>
              <span className="text-sm text-muted-foreground">{label}</span>
            </button>
          );
        })}
      </div>
      <div className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Publisher or platform"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="h-10 max-w-full rounded-lg border bg-card px-2 text-sm"
          >
            <option value="">All sources ({sources.length})</option>
            {sources.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <label className="flex h-10 min-w-0 grow items-center gap-2 rounded-lg border px-3 text-sm">
            <Search size={16} aria-hidden />
            <input
              aria-label="Search publisher reports"
              placeholder="Search titles, reports or dates"
              type="search"
              className="min-w-0 flex-1"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <span className="text-sm text-muted-foreground" role="status">
            {items.length} of {rows.length}
          </span>
          {(query || source) && (
            <button
              className="cursor-pointer px-2 text-sm text-teal-700 hover:underline dark:text-teal-300"
              onClick={clear}
            >
              Clear filters
            </button>
          )}
        </div>
        <div className="mt-3 max-h-96 overflow-auto" key={JSON.stringify([source, query])}>
          {items.length ? (
            <table className="w-full text-left text-sm tabular-nums [&_td]:py-2 [&_td]:pr-3 [&_th]:py-2">
              <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
                <tr>
                  <th>Source</th>
                  <th>Metric</th>
                  <th className="pr-3 text-right">Value</th>
                  <th>Reported (ET)</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr
                    key={JSON.stringify([r.source, r.label])}
                    className="border-t hover:bg-muted/50"
                  >
                    <td>
                      <button
                        onClick={() => setSource(r.source === source ? "" : r.source)}
                        className="cursor-pointer text-left text-teal-700 hover:underline dark:text-teal-300"
                      >
                        {r.source}
                      </button>
                    </td>
                    <td>{r.label}</td>
                    <td className="text-right font-semibold">{amount(r)}</td>
                    <td
                      className={cn(
                        "w-32 whitespace-nowrap",
                        r.day !== today && "text-muted-foreground",
                      )}
                    >
                      {r.day}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="py-4 text-sm">
              {rows.length ? "No matching reports." : "No platform readings yet."}
            </p>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <span className="mr-auto text-xs text-muted-foreground">
            ¹ Requests exclude identified bots and may include repeat visits.
          </span>
          <Link className="hover:underline" href="/newsletters">
            Newsletter performance →
          </Link>
          <Link className="hover:underline" href="/youtube">
            YouTube performance →
          </Link>
          <Link className="hover:underline" href="/affiliates">
            Affiliate conversions →
          </Link>
        </div>
      </div>
    </section>
  );
}
