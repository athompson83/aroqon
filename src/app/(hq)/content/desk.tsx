"use client";
import { useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { states, type Release } from "@/lib/release-desk";
import { cn } from "@/lib/utils";
export function Desk({ rows }: { rows: Release[] }) {
  const [query, setQuery] = useState(""),
    [brand, setBrand] = useState(""),
    [status, setStatus] = useState<(typeof states)[number]>("All");
  const filtered = rows.filter(
    (x) =>
      (!brand || x.brand === brand) &&
      [x.name, x.brand, x.format, x.evidence]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const selected = filtered.filter((x) => status === "All" || x.status === status);
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {states.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === status}
            onClick={() => setStatus(s)}
            className={cn(
              "rounded-2xl border px-4 py-3 text-left text-xs hover:border-primary",
              s === status ? "border-primary bg-accent" : "bg-card",
            )}
          >
            {s}
            <span className="mt-2 block text-2xl font-semibold">
              {s === "All" ? filtered.length : filtered.filter((x) => x.status === s).length}
            </span>
          </button>
        ))}
      </div>
      <section className="overflow-hidden rounded-2xl border bg-card">
        <div className="flex flex-wrap items-center gap-3 border-b p-4 text-sm">
          <label className="flex min-w-0 flex-[1_1_15rem] items-center gap-2 rounded-xl border bg-background px-3">
            <Search className="shrink-0 text-muted-foreground" size={17} />
            <input
              className="h-11 min-w-0 flex-1"
              type="search"
              aria-label="Search assets"
              placeholder="Search topics, brands or formats"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="flex min-w-0 items-center gap-2">
            Brand
            <select
              className="h-11 min-w-0 rounded-xl border bg-background px-3"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            >
              <option value="">All brands</option>
              {[...new Set(rows.map((x) => x.brand))].sort().map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="hidden grid-cols-[43%_26%_31%] border-b px-4 py-2 text-xs text-muted-foreground md:grid">
          <span>Asset / collection</span>
          <span>Brand / format</span>
          <span>Publishing evidence</span>
        </div>
        <ul className="divide-y">
          {selected.map((x, i) => (
            <li
              key={i}
              className="grid gap-y-2 px-4 py-3 text-xs [overflow-wrap:anywhere] hover:bg-muted/60 md:grid-cols-[43%_26%_31%]"
            >
              <div className="pr-4 text-sm font-semibold">
                {x.url ? (
                  <a
                    className="hover:text-primary hover:underline"
                    href={x.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {x.name} <ArrowUpRight size={14} className="inline text-muted-foreground" />
                  </a>
                ) : (
                  x.name
                )}
              </div>
              <div className="pr-4">
                <strong>{x.brand}</strong> · {x.format}
              </div>
              <div>
                <span
                  className={cn(
                    "inline-block rounded-lg px-2 py-1 font-semibold",
                    x.status === "Hold"
                      ? "bg-bad/10 text-bad"
                      : x.status === "Published"
                        ? "bg-good/10 text-good"
                        : x.status === "Verify status"
                          ? "bg-warn/10 text-warn"
                          : "bg-accent text-primary",
                  )}
                >
                  {x.status}
                </span>
                <p className="mt-1 text-muted-foreground">{x.evidence}</p>
              </div>
            </li>
          ))}
        </ul>
        {!selected.length && (
          <p className="p-6 text-sm">No matching assets. Try another status, search or brand.</p>
        )}
      </section>
    </>
  );
}
