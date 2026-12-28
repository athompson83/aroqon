import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";

import { Panel } from "@/components/hq/ui";
import { ageLabel } from "@/lib/status";
import { cn } from "@/lib/utils";

type Source = {
  source: string;
  label: string;
  state: string;
  windowHours: number;
  lastReported: string | null;
};

export function Freshness({ rows, now }: { rows: Source[]; now: number }) {
  const current = rows.filter((row) => row.state === "Current");
  const late = rows.filter((row) => row.state !== "Current");
  const ratio = rows.length ? current.length / rows.length : 0;
  const item = (row: Source) => (
    <li key={row.source} className="flex items-center justify-between gap-2 py-2.5">
      <div>
        <div className="text-sm font-medium">{row.label}</div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          {row.lastReported ? ageLabel(row.lastReported, now) + " ago" : "No report received"} ·
          expected within {row.windowHours}h
        </div>
      </div>
      <span
        className={cn(
          "shrink-0 rounded-md px-2 py-1 text-xs font-medium",
          row.state === "Current" ? "bg-good/10 text-good" : "bg-warn/10 text-warn",
        )}
      >
        {row.state}
      </span>
    </li>
  );

  return (
    <Panel
      title="Data freshness"
      action={
        <Link
          href="/reports"
          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
        >
          View reports <ArrowUpRight aria-hidden size={14} />
        </Link>
      }
    >
      <div className="mb-1 flex items-center gap-4 rounded-xl bg-muted/70 p-3">
        <div className="relative grid size-16 shrink-0 place-items-center">
          <svg
            viewBox="0 0 40 40"
            aria-hidden
            className="absolute inset-0 size-full -rotate-90"
            fill="none"
            strokeWidth="4"
          >
            <circle cx="20" cy="20" r="17" stroke="var(--border)" />
            <circle
              cx="20"
              cy="20"
              r="17"
              pathLength={100}
              stroke="var(--primary)"
              strokeDasharray={`${ratio * 100} 100`}
              strokeLinecap={ratio ? "round" : "butt"}
            />
          </svg>
          <span className="text-sm font-semibold tabular-nums">
            {rows.length ? Math.round(ratio * 100) + "%" : "—"}
          </span>
        </div>
        <div>
          <p className="font-semibold tabular-nums">
            {current.length} of {rows.length} sources current
          </p>
          <p className={cn("mt-1 text-sm", late.length ? "text-warn" : "text-muted-foreground")}>
            {late.length} overdue or missing
          </p>
        </div>
      </div>
      {late.length > 0 && <ul className="divide-y">{late.map(item)}</ul>}
      {current.length > 0 && (
        <details className="group mt-1 border-t text-sm">
          <summary className="flex list-none items-center justify-between gap-2 pt-3 font-medium text-primary">
            Current sources ({current.length})
            <ChevronDown size={16} className="group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="mt-1 divide-y">{current.map(item)}</ul>
        </details>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Evaluated{" "}
        {new Date(now).toLocaleString("en-US", {
          timeZone: "America/New_York",
          timeZoneName: "short",
        })}
      </p>
    </Panel>
  );
}
