"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import type { BrandSummaries } from "@/lib/brand-summary";

const offices: Record<keyof BrandSummaries, [string, string][]> = {
  rise: [
    ["Rise leads", "https://www.riseswfl.com/console/leads"],
    ["Contacts", "https://www.riseswfl.com/console/contacts"],
    ["Revenue", "https://www.riseswfl.com/console/revenue"],
  ],
  proficiencyai: [
    ["Owner CRM", "https://www.proficiencyai.net/owner-crm"],
    ["Accounts", "https://www.proficiencyai.net/owneraccounts"],
    ["Subscriptions", "https://www.proficiencyai.net/subscriptionmanagement"],
  ],
  axtevi: [
    ["Captivate support", "https://captivate.axtevi.com/owner/support"],
    ["Captivate accounts", "https://captivate.axtevi.com/owner/accounts"],
    ["Captivate revenue", "https://captivate.axtevi.com/owner/revenue"],
  ],
  certivo: [
    ["Certivo admin", "https://www.certivo.tools/admin"],
    ["Organizations", "https://www.certivo.tools/admin/organizations"],
  ],
};

const link = "text-teal-700 hover:underline dark:text-teal-300";

export function BusinessSummary({
  brand,
  summaries,
}: {
  brand: string;
  summaries: BrandSummaries;
}) {
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function dismiss(event: Event) {
      if (
        panel.current?.open &&
        event.target instanceof Node &&
        !panel.current.contains(event.target)
      )
        panel.current.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);

  if (!Object.hasOwn(summaries, brand)) return null;
  const key = brand as keyof BrandSummaries;
  const { name, openCount, readings, tasks } = summaries[key];
  const product = (slug: string | null) =>
    brand === "axtevi" && slug ? slug.charAt(0).toUpperCase() + slug.slice(1) + " · " : "";
  const first = readings[0];

  return (
    <details
      key={key}
      ref={panel}
      className="group relative shrink-0 border-b bg-card text-xs"
      onKeyDown={(e) => {
        if (e.key === "Escape" && e.currentTarget.open) {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-3 px-4 hover:bg-muted/60 focus-visible:outline-2">
        <span className="truncate font-medium">{name} operations</span>
        <span className="shrink-0 text-muted-foreground">
          {openCount} open {openCount === 1 ? "task" : "tasks"}
        </span>
        {first && (
          <span className="hidden truncate text-muted-foreground md:block">
            {product(first.project)}
            {first.label} · {first.amount} as of {first.date}
          </span>
        )}
        <ChevronDown aria-hidden className="ml-auto size-4 shrink-0 group-open:rotate-180" />
      </summary>
      <div className="absolute left-0 top-full z-40 max-h-[min(50dvh,26rem)] w-full max-w-xl space-y-3 overflow-auto rounded-b-lg border bg-card p-4 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <strong>Open tasks</strong>
          <Link href="/todo" className={link}>
            All HQ tasks
          </Link>
        </div>
        {tasks.length ? (
          <ul className="space-y-2">
            {tasks.map((task) => (
              <li key={task.id}>
                <Link className={link} href={`/todo#task-${task.id}`}>
                  {product(task.project)}
                  {task.title}
                </Link>
                {task.blocked && (
                  <span className="text-amber-700 dark:text-amber-300"> · Blocked</span>
                )}
                {task.due && <span className="text-muted-foreground"> · Due {task.due}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No open tasks for {name}.</p>
        )}
        {readings.length > 0 && (
          <dl className="divide-y border-t">
            {readings.map((r) => (
              <div key={r.project + r.label} className="flex justify-between gap-3 py-2">
                <dt>
                  {product(r.project)}
                  {r.label}
                  <span className="block break-words text-muted-foreground">
                    {r.date} · {r.source}
                  </span>
                </dt>
                <dd className="font-medium tabular-nums">{r.amount}</dd>
              </div>
            ))}
          </dl>
        )}
        <nav
          aria-label={name + " external tools"}
          className="flex flex-wrap items-center gap-3 border-t pt-3"
        >
          <span className="text-muted-foreground">Outside HQ</span>
          {offices[key].map(([label, href]) => (
            <a key={href} href={href} className={link} target="_blank" rel="noopener noreferrer">
              {label} <ArrowUpRight className="inline size-3" aria-hidden />
            </a>
          ))}
        </nav>
      </div>
    </details>
  );
}
