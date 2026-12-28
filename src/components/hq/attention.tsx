"use client";

import { useOptimistic, useState, useTransition } from "react";
import { BellOff, Check, ChevronDown, ExternalLink } from "lucide-react";

import { signalAction } from "@/lib/actions";
import type { Signal } from "@/lib/hq-types";
import { cn } from "@/lib/utils";

const SEVERITY = {
  critical: { dot: "bg-bad", label: "Critical", text: "text-bad" },
  warning: { dot: "bg-warn", label: "Warning", text: "text-warn" },
  info: { dot: "bg-primary", label: "Info", text: "text-primary" },
} as const;

// Open signals from every monitor, worst first. Resolving or muting one hides
// it at once; the monitor's next run reopens it if the problem is still there
// (muted ones stay muted).
export function Attention({
  signals,
  projectNames,
  sourceLabels,
  ages,
}: {
  signals: Signal[];
  projectNames: Record<string, string>;
  sourceLabels: Record<string, string>;
  ages: Record<string, string>;
}) {
  const [shown, hide] = useOptimistic(signals, (state, id: string) =>
    state.filter((s) => s.id !== id),
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  // Critical issues stay visible even when the lower-priority list is collapsed.
  const limit = Math.max(5, shown.filter((signal) => signal.severity === "critical").length);
  const visible = expanded ? shown : shown.slice(0, limit);
  const [, startTransition] = useTransition();

  function act(id: string, status: "resolved" | "muted") {
    startTransition(async () => {
      hide(id);
      const r = await signalAction({ id, status });
      setError(r.ok ? null : r.error);
    });
  }

  if (!shown.length) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="h-2 w-2 rounded-full bg-muted-foreground" /> No open issues recorded.
      </p>
    );
  }

  return (
    <div>
      {error && <p className="mb-2 text-sm text-bad">{error}</p>}
      <ul id="hq-issues" className="divide-y">
        {visible.map((s) => {
          const sev = SEVERITY[s.severity];
          return (
            <li key={s.id} className="py-3 text-sm first:pt-0">
              <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1">
                <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", sev.dot)} />
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {s.detail ? (
                    <button
                      type="button"
                      className="inline-flex items-start gap-1 text-left font-medium hover:text-primary"
                      aria-expanded={openId === s.id}
                      onClick={() => setOpenId(openId === s.id ? null : s.id)}
                    >
                      {s.title}
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          "mt-0.5 size-4 shrink-0 text-muted-foreground",
                          openId === s.id && "rotate-180",
                        )}
                      />
                    </button>
                  ) : (
                    <div className="font-medium">{s.title}</div>
                  )}
                  <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                    <span className={sev.text}>{sev.label}</span>
                    {s.project_slug && (
                      <span>{projectNames[s.project_slug] ?? s.project_slug}</span>
                    )}
                    <span>{sourceLabels[s.source] ?? s.source}</span>
                    <span>seen {ages[s.id]} ago</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 max-sm:ml-5 max-sm:w-full">
                  {s.url && /^https:\/\//.test(s.url) && (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                      title="Open evidence"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => act(s.id, "resolved")}
                    className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-good"
                    title="Mark resolved (reopens if the monitor still sees it)"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => act(s.id, "muted")}
                    className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    title="Mute (stays hidden even if reported again)"
                  >
                    <BellOff className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {openId === s.id && s.detail && (
                <p className="ml-5 mt-2 rounded-lg bg-muted p-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                  {s.detail}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {shown.length > limit && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="hq-issues"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-muted px-4 py-2.5 text-sm font-medium text-primary hover:bg-accent"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show fewer issues" : `Show all ${shown.length} issues`}
          <ChevronDown aria-hidden size={16} className={expanded ? "rotate-180" : ""} />
        </button>
      )}
    </div>
  );
}
