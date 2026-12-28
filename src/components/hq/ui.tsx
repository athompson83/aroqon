import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "hq-panel min-w-0 rounded-2xl border bg-card p-4 [overflow-wrap:anywhere] sm:p-5",
        className,
      )}
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {action && <div className="ml-auto text-xs text-muted-foreground">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: "good" | "warn" | "bad";
}) {
  return (
    <div className="hq-panel rounded-2xl border bg-card p-3 sm:p-4">
      <div className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground sm:text-sm">
        {label}
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-lg sm:size-8",
            tone === "good" && "bg-good/10 text-good",
            tone === "warn" && "bg-warn/10 text-warn",
            tone === "bad" && "bg-bad/10 text-bad",
            !tone && "bg-accent text-primary",
          )}
        >
          <Icon size={16} aria-hidden />
        </span>
      </div>
      <div
        className={cn(
          "mt-1 text-[1.75rem] font-semibold tracking-tight tabular-nums sm:text-3xl",
          tone === "good" && "text-good",
          tone === "warn" && "text-warn",
          tone === "bad" && "text-bad",
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

const DOT = {
  green: "bg-good",
  on_track: "bg-good",
  yellow: "bg-warn",
  drifting: "bg-warn",
  idle: "bg-muted-foreground",
  red: "bg-bad",
  blocked: "bg-bad",
  unknown: "bg-border",
} as const;

export function Dot({ status }: { status: keyof typeof DOT }) {
  return <span className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full", DOT[status])} />;
}

export function Sparkline({ points }: { points: { value: number }[] }) {
  if (points.length < 2) return null;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const d = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 26}`)
    .join(" ");
  return (
    <svg
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      className="h-8 w-24 max-w-full text-primary"
    >
      <polygon points={`0,30 ${d} 100,30`} fill="currentColor" fillOpacity=".09" />
      <polyline
        points={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
