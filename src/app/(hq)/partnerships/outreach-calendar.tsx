"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import {
  Bell,
  CalendarCheck2,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Send,
} from "lucide-react";
import { editableStage, finished, type Prospect } from "@/lib/outreach";
import {
  calendarItems,
  meetingTime,
  monthDays,
  moveDay,
  moveMonth,
  type CalendarItem,
  type CalendarKind,
  type ScheduleDraft,
} from "@/lib/outreach-calendar";
import { cn } from "@/lib/utils";

type Props = {
  rows: Prospect[];
  today: string;
  filtered: boolean;
  scope: string;
  only?: CalendarKind;
  onOpen: (id: string, draft?: ScheduleDraft) => void;
};

const kinds: CalendarKind[] = ["meeting", "review", "automatic"];
const styles = {
  meeting: {
    label: "Meeting",
    icon: CalendarCheck2,
    color: "bg-violet-100 text-violet-900 dark:bg-violet-400/20 dark:text-violet-200",
    dot: "bg-violet-500",
  },
  review: {
    label: "Reminder",
    icon: Bell,
    color: "bg-teal-100 text-teal-950 dark:bg-teal-400/20 dark:text-teal-100",
    dot: "bg-teal-500",
  },
  automatic: {
    label: "Follow-up",
    icon: Send,
    color: "bg-sky-100 text-sky-950 dark:bg-sky-400/20 dark:text-sky-100",
    dot: "bg-sky-500",
  },
};
const month = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const full = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });
const short = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const nav =
  "inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border bg-card text-xs font-semibold hover:border-teal-600 hover:bg-teal-500/10 focus-visible:outline-2 disabled:opacity-40 disabled:hover:border-border disabled:hover:bg-card";
const pageSize = 4;

function counts(items: CalendarItem[]) {
  return kinds
    .map((kind) => ({ kind, count: items.filter((i) => i.kind === kind).length }))
    .filter((i) => i.count);
}

function summary(kind: CalendarKind, count: number) {
  return count + " " + styles[kind].label.toLowerCase() + (count === 1 ? "" : "s");
}

function Planner({ rows, day, onOpen }: Pick<Props, "rows" | "onOpen"> & { day: string }) {
  const [id, setId] = useState("");
  const available = rows
    .filter((r) => editableStage(r.stage) && !finished(r.stage))
    .sort((a, b) => a.company.localeCompare(b.company, "en-US"));
  const lead = available.find((r) => r.id === id);
  if (!available.length) return null;
  return (
    <details className="rounded-xl border bg-card p-3 text-xs">
      <summary className="cursor-pointer font-semibold text-teal-800 dark:text-teal-200">
        <CalendarPlus className="mr-1 inline-block align-middle" aria-hidden size={15} /> Schedule a
        prospect
      </summary>
      <label className="mt-3 block font-medium">
        Prospect
        <select
          className="mt-1 block min-h-10 w-full rounded-lg border bg-background px-2 text-sm"
          value={lead?.id ?? ""}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">Choose a prospect</option>
          {available.map((r) => (
            <option key={r.id} value={r.id}>
              {r.company} · {r.name || r.email}
            </option>
          ))}
        </select>
      </label>
      {lead && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["review", "meeting"] as const).map((kind) => {
            const current = kind === "review" ? lead.review : lead.meeting?.date;
            return (
              <button
                key={kind}
                type="button"
                aria-haspopup="dialog"
                className={cn(nav, "flex-col gap-1 px-1 py-2")}
                onClick={() => onOpen(lead.id, { kind, day, revision: lead.revision })}
              >
                {(current ? "Move " : "Set ") + styles[kind].label.toLowerCase()}
                {current && (
                  <span className="font-normal text-muted-foreground">
                    From {short.format(new Date(current))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </details>
  );
}

function Agenda({
  day,
  items,
  today,
  onOpen,
}: Pick<Props, "today" | "onOpen"> & { day: string; items: CalendarItem[] }) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(items.length / pageSize);
  const current = Math.min(page, pages - 1);
  const from = current * pageSize;
  if (!items.length)
    return (
      <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
        Nothing scheduled for this day.
      </p>
    );
  return (
    <div className="space-y-2">
      {pages > 1 && (
        <div className="flex items-center justify-between gap-1 text-xs">
          <span role="status" className="font-medium tabular-nums">
            {from + 1}–{Math.min(from + pageSize, items.length)} of {items.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={nav}
              aria-label="Previous agenda page"
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft size={15} />
            </button>
            <select
              className="min-h-9 rounded-lg border bg-card px-1"
              aria-label="Agenda page"
              value={current}
              onChange={(e) => setPage(Number(e.target.value))}
            >
              {Array.from({ length: pages }, (_, n) => (
                <option value={n} key={n}>
                  Page {n + 1}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={nav}
              aria-label="Next agenda page"
              disabled={current + 1 === pages}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
      {items.slice(from, from + pageSize).map(({ row, kind }) => {
        const { icon: Icon, label, color } = styles[kind];
        const overdue = day < today && kind !== "meeting";
        return (
          <button
            type="button"
            key={row.id + "-" + kind}
            aria-haspopup="dialog"
            onClick={() => onOpen(row.id)}
            className="group block w-full min-w-0 rounded-xl border bg-card p-3 text-left transition-colors hover:border-teal-600 hover:bg-teal-500/5 focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <span className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold",
                  color,
                )}
              >
                <Icon aria-hidden size={12} />{" "}
                {kind === "automatic" ? "Automatic follow-up" : label}
              </span>
              {kind === "meeting" && row.meeting && (
                <span className="text-xs font-semibold tabular-nums">
                  {meetingTime(row.meeting)} ET
                </span>
              )}
              {overdue && (
                <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Overdue
                </span>
              )}
              <ChevronRight
                size={14}
                aria-hidden
                className="ml-auto text-muted-foreground group-hover:text-teal-600"
              />
            </span>
            <span className="block truncate text-sm font-semibold">{row.company}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {row.name || row.email}
            </span>
            <span className="mt-1.5 line-clamp-2 text-xs leading-relaxed [overflow-wrap:anywhere]">
              {row.nextStep || row.topic}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function OutreachCalendar({ rows, today, filtered, scope, only, onOpen }: Props) {
  const all = calendarItems(rows);
  const [choice, setFilter] = useState<CalendarKind | "all">("all");
  const filter = only ?? choice;
  const items = filter === "all" ? all : all.filter((i) => i.kind === filter);
  const byDay = new Map<string, CalendarItem[]>();
  for (const item of items) {
    if (!byDay.has(item.day)) byDay.set(item.day, []);
    byDay.get(item.day)!.push(item);
  }
  const scheduled = [...byDay.keys()];
  const nearest = (events: CalendarItem[]) =>
    events.find((i) => i.day >= today)?.day ?? events.at(-1)?.day ?? today;
  const [day, setDay] = useState(() => (filtered ? nearest(items) : today));
  // Search can find a lead in another month. Live refreshes should leave the chosen day alone.
  const [lastScope, setLastScope] = useState(scope);
  if (lastScope !== scope) {
    setLastScope(scope);
    setDay(filtered || filter !== "all" ? nearest(items) : today);
  }
  const selected = byDay.get(day) ?? [];
  const days = monthDays(day);
  const monthKey = day.slice(0, 7);
  const upcoming = scheduled.filter((date) => date > day).slice(0, selected.length ? 1 : 3);
  const previous = scheduled.findLast((date) => date < day);
  const grid = useRef<HTMLDivElement>(null);

  function changeMonth(step: number) {
    const next = moveMonth(day, step);
    const yearMonth = next.slice(0, 7);
    setDay(
      today.startsWith(yearMonth)
        ? today
        : (scheduled.find((date) => date.startsWith(yearMonth)) ?? yearMonth + "-01"),
    );
  }
  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    const offset: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (!Object.hasOwn(offset, event.key)) return;
    event.preventDefault();
    const next = moveDay(day, offset[event.key]);
    setDay(next);
    requestAnimationFrame(() =>
      grid.current?.querySelector<HTMLButtonElement>('[data-day="' + next + '"]')?.focus(),
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section
        aria-label="Outreach calendar"
        className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm"
      >
        <header className="space-y-3 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold tracking-tight sm:text-xl" aria-live="polite">
              {month.format(new Date(day))}
            </h3>
            <div className="flex items-center gap-1">
              <button type="button" className={cn(nav, "mr-1 px-3")} onClick={() => setDay(today)}>
                Today
              </button>
              <button
                type="button"
                className={nav}
                aria-label="Previous month"
                onClick={() => changeMonth(-1)}
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
              <button
                type="button"
                className={nav}
                aria-label="Next month"
                onClick={() => changeMonth(1)}
              >
                <ChevronRight size={16} aria-hidden />
              </button>
            </div>
          </div>
          <div
            role="group"
            aria-label="Schedule type"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(only ? [only] : ["all" as const, ...kinds]).map((key) => {
              const Icon = key === "all" ? null : styles[key].icon;
              const total =
                key === "all" ? all.length : all.filter((item) => item.kind === key).length;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={!!only}
                  aria-pressed={filter === key}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-transparent px-2 py-1 text-xs font-medium hover:border-current aria-pressed:border-current",
                    key === "all" ? "bg-muted" : styles[key].color,
                  )}
                  onClick={() => {
                    setFilter(key);
                    setDay(
                      key === "all" && !filtered
                        ? today
                        : nearest(all.filter((i) => key === "all" || i.kind === key)),
                    );
                  }}
                >
                  {Icon && <Icon size={13} aria-hidden />}
                  {key === "all" ? "All" : styles[key].label + "s"}{" "}
                  <span className="font-bold tabular-nums">{total}</span>
                </button>
              );
            })}
          </div>
        </header>
        <div className="grid grid-cols-7 border-y bg-muted/70 py-2 text-center text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div
          ref={grid}
          role="group"
          aria-label="Calendar dates"
          className="grid grid-cols-7 gap-px bg-border"
        >
          {days.map((date, index) => {
            const events = byDay.get(date) ?? [];
            const groups = counts(events);
            const active = date === day;
            const current = date === today;
            const outside = !date.startsWith(monthKey);
            const label = [
              full.format(new Date(date)),
              ...groups.map((g) => summary(g.kind, g.count)),
              ...(events.length === 1 ? [events[0].row.company] : []),
            ].join(", ");
            return (
              <button
                key={date}
                type="button"
                data-day={date}
                aria-label={label}
                title={label}
                aria-pressed={active}
                aria-current={current ? "date" : undefined}
                tabIndex={active ? 0 : -1}
                onKeyDown={navigate}
                onClick={() => setDay(date)}
                className={cn(
                  "flex min-h-14 min-w-0 flex-col items-center gap-1 bg-card px-0.5 py-1 text-left transition-colors hover:bg-teal-50 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-700 sm:min-h-[5.25rem] sm:items-start sm:p-1.5 dark:hover:bg-teal-900/60",
                  (index % 7 === 0 || index % 7 === 6) && "bg-muted/40",
                  outside && "bg-muted/70 text-muted-foreground",
                  active &&
                    "bg-teal-50 ring-2 ring-teal-600 ring-inset dark:bg-teal-900/50 dark:ring-teal-400",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums",
                    current &&
                      "bg-teal-700 font-bold text-white dark:bg-teal-300 dark:text-slate-950",
                    active && !current && "font-bold text-teal-800 dark:text-teal-200",
                  )}
                >
                  {Number(date.slice(-2))}
                </span>
                {groups.map(({ kind, count }) => {
                  const { icon: Icon, color } = styles[kind];
                  return (
                    <span
                      key={kind}
                      className={cn(
                        "hidden w-full min-w-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] leading-tight font-semibold sm:flex",
                        color,
                      )}
                    >
                      <Icon size={11} aria-hidden className="shrink-0" />
                      <span className="truncate">
                        {events.length === 1 ? events[0].row.company : summary(kind, count)}
                      </span>
                    </span>
                  );
                })}
                {events.length > 0 && (
                  <span className="flex flex-wrap items-center justify-center gap-0.5 text-[10px] font-semibold sm:hidden">
                    {groups.map((g) => (
                      <span
                        key={g.kind}
                        className={cn("size-1.5 rounded-full", styles[g.kind].dot)}
                      />
                    ))}{" "}
                    {events.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
      <aside
        aria-label="Day agenda"
        className="min-w-0 overflow-hidden rounded-2xl border bg-muted/30"
      >
        <header className="flex items-center justify-between gap-2 bg-[#092332] px-4 py-3 text-white">
          <div aria-live="polite">
            <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-teal-200 uppercase">
              <Clock3 size={13} aria-hidden /> {day === today ? "Today" : "Agenda"} ·{" "}
              {selected.length} {selected.length === 1 ? "item" : "items"}
            </div>
            <h3 className="text-sm font-semibold">{full.format(new Date(day))}</h3>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              aria-label="Previous scheduled date"
              title="Previous scheduled date"
              className="rounded-lg border border-white/25 p-2 hover:bg-white/10 disabled:opacity-40"
              type="button"
              disabled={!previous}
              onClick={() => previous && setDay(previous)}
            >
              <ChevronLeft size={14} aria-hidden />
            </button>
            <button
              aria-label="Next scheduled date"
              title="Next scheduled date"
              className="rounded-lg border border-white/25 p-2 hover:bg-white/10 disabled:opacity-40"
              type="button"
              disabled={!upcoming.length}
              onClick={() => setDay(upcoming[0])}
            >
              <ChevronRight size={14} aria-hidden />
            </button>
          </div>
        </header>
        <div className="space-y-3 p-3">
          <Planner key={"plan-" + day} day={day} rows={rows} onOpen={onOpen} />
          <Agenda key={day + filter} day={day} items={selected} today={today} onOpen={onOpen} />
          {!!upcoming.length && (
            <section className="space-y-1">
              <h4 className="px-1 py-1 text-xs font-semibold text-muted-foreground">Up next</h4>
              {upcoming.map((date) => (
                <button
                  type="button"
                  key={date}
                  onClick={() => setDay(date)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-transparent px-2 py-2 text-left hover:border-teal-500 hover:bg-card"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {short.format(new Date(date))}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {counts(byDay.get(date)!).map((g) => (
                        <span
                          key={g.kind}
                          className={cn(
                            "rounded px-1.5 py-0.5 text-[11px] font-medium",
                            styles[g.kind].color,
                          )}
                        >
                          {summary(g.kind, g.count)}
                        </span>
                      ))}
                    </span>
                  </span>
                  <ChevronRight size={15} aria-hidden className="shrink-0 text-muted-foreground" />
                </button>
              ))}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
