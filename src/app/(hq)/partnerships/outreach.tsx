"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  Columns3,
  ChevronRight,
  List,
  X,
  CalendarClock,
  ChevronDown,
  Paperclip,
  Search,
} from "lucide-react";
import type { Prospect } from "@/lib/outreach";
import { cn } from "@/lib/utils";
import { OutreachControls } from "./outreach-controls";

type Entry = Prospect["events"][number];
const stages: Record<Prospect["stage"], string> = {
  contacted: "Contacted",
  proposal: "Proposal",
  replied: "Replied",
  paused: "Paused",
  declined: "Declined",
  booked: "Booked",
  closed: "Closed",
  opted_out: "Opted out",
  sending: "In progress",
};
const channels = { linkedin: "LinkedIn", gmail: "Gmail", resend: "Resend" };
const kinds: Record<Entry["kind"], string> = {
  pitch: "Pitch",
  proposal: "Proposal",
  reply: "Reply",
  auto_reply: "Automatic reply",
  ack: "Acknowledgment",
  followup: "Follow-up",
  bounce: "Delivery failure",
  opt_out: "Opt-out",
};
const eastern = "America/New_York";
const dateKey = new Intl.DateTimeFormat("sv-SE", { timeZone: eastern });
const timestamp = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: eastern,
});
const calendar = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
});

function nextDate(row: Prospect) {
  return row.stage === "contacted" || row.stage === "proposal" ? row.due : null;
}

function Timeline({ row }: { row: Prospect }) {
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Conversation</h4>
        <span className="text-xs text-muted-foreground">Newest first · Eastern time</span>
      </div>
      {row.email && <p className="break-all text-sm">{row.email}</p>}
      <ol className="ml-1.5 border-l pl-5">
        {[...row.events].reverse().map((entry) => (
          <li key={entry.id} className="relative space-y-2 pb-6 last:pb-1">
            <span
              aria-hidden
              className={cn(
                "absolute top-1 -left-[26px] size-2.5 rounded-full ring-4 ring-card",
                entry.channel === "linkedin" ? "bg-sky-600" : "bg-teal-600",
              )}
            />
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
              <span className="font-semibold">
                {channels[entry.channel]} · {kinds[entry.kind]}
              </span>
              <time className="text-muted-foreground" dateTime={entry.at}>
                {timestamp.format(new Date(entry.at))} ET
              </time>
              {entry.link && /^https:\/\//i.test(entry.link) && (
                <a
                  className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2"
                  href={entry.link}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open source <ArrowUpRight aria-hidden size={12} />
                </a>
              )}
            </div>
            {entry.subject && <p className="text-sm font-medium">{entry.subject}</p>}
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{entry.body}</p>
            {entry.attachment && (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Paperclip aria-hidden className="shrink-0" size={14} />
                <span>{entry.attachment}</span>
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function dateLabel(day: string, today: string) {
  if (day === today) return "today";
  return (day < today ? "overdue · " : "") + calendar.format(new Date(day));
}

type LeadProps = { row: Prospect; today: string };

function Dates({ row, today }: LeadProps) {
  const due = nextDate(row);
  return (
    <span className="block space-y-1 text-xs text-muted-foreground">
      {row.review && (
        <time
          dateTime={row.review}
          className={cn(
            "block font-semibold",
            row.review <= today
              ? "text-amber-800 dark:text-amber-200"
              : "text-teal-800 dark:text-teal-200",
          )}
        >
          Review · {dateLabel(row.review, today)}
        </time>
      )}
      {due ? (
        <time
          dateTime={due}
          className={cn(
            "block",
            due <= today && "font-semibold text-amber-800 dark:text-amber-200",
          )}
        >
          Follow-up · {dateLabel(due, today)}
        </time>
      ) : (
        <span className="block">
          {row.review ? "Automatic follow-up off" : "No follow-up scheduled"}
        </span>
      )}
    </span>
  );
}

function sources(row: Prospect) {
  return [...new Set(row.events.map((entry) => channels[entry.channel]))].join(" + ");
}

function Stage({ row }: { row: Prospect }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
        row.stage === "booked" || row.stage === "replied"
          ? "bg-teal-500/15 text-teal-800 dark:text-teal-200"
          : row.stage === "proposal"
            ? "bg-sky-500/15 text-sky-800 dark:text-sky-200"
            : row.stage === "paused" || row.stage === "sending"
              ? "bg-amber-500/15 text-amber-800 dark:text-amber-200"
              : "bg-muted",
      )}
    >
      {stages[row.stage]}
      {row.amount !== null && ` · ${usd.format(row.amount)}`}
    </span>
  );
}

function ProspectRow({ row, today }: LeadProps) {
  return (
    <details
      id={`prospect-${row.id}`}
      className="group/prospect scroll-mt-24 bg-card [overflow-wrap:anywhere] open:ring-1 open:ring-inset open:ring-teal-600/50"
    >
      <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 p-4 hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_1rem] [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{row.company}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{row.topic}</span>
          {row.nextStep && (
            <span className="mt-1 line-clamp-2 text-xs font-medium">{row.nextStep}</span>
          )}
        </span>
        <span className="col-start-1 row-start-2 text-xs sm:col-auto sm:row-auto">
          <span className="block font-medium">{row.name || row.email}</span>
          <span className="mt-0.5 block text-muted-foreground">{sources(row)}</span>
        </span>
        <span className="col-start-2 row-start-1 text-right sm:col-auto sm:row-auto">
          <Stage row={row} />
          <span className="mt-1 block">
            <Dates row={row} today={today} />
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className="justify-self-end text-muted-foreground group-open/prospect:rotate-180"
          size={16}
        />
      </summary>
      <div className="space-y-5 border-t border-dashed p-4 sm:p-6">
        {row.note && (
          <p className="rounded-lg bg-muted/70 p-3 text-sm whitespace-pre-wrap">{row.note}</p>
        )}
        {row.events.length > 0 && <Timeline row={row} />}
        <OutreachControls row={row} />
      </div>
    </details>
  );
}

function LeadDialog({ row, onClose }: { row: Prospect; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);
  function dismiss() {
    dialog.current?.close();
    onClose();
    (
      document.getElementById(`prospect-${row.id}`) ?? document.getElementById("outreach-search")
    )?.focus({ preventScroll: true });
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="lead-title"
      className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-5xl overflow-y-auto overscroll-contain rounded-2xl border bg-card text-card-foreground shadow-2xl backdrop:bg-slate-950/50 [overflow-wrap:anywhere]"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b bg-card p-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="line-clamp-2 text-lg font-semibold" id="lead-title">
              {row.company}
            </h3>
            <Stage row={row} />
          </div>
          <p className="mt-1 line-clamp-2 text-sm">
            {row.name || row.email} · {sources(row)}
          </p>
          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{row.topic}</p>
        </div>
        <button
          type="button"
          aria-label="Close prospect"
          className="rounded-lg border p-2.5 hover:bg-muted"
          onClick={dismiss}
        >
          <X size={18} aria-hidden />
        </button>
      </header>
      <div className="grid items-start gap-6 p-4 sm:p-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <h4 className="text-sm font-semibold">Edit tracking</h4>
          <OutreachControls row={row} />
        </div>
        <Timeline row={row} />
      </div>
    </dialog>
  );
}

type BoardProps = { rows: Prospect[]; today: string; onOpen: (id: string) => void };

function Lane({ title, dot, rows, today, onOpen }: BoardProps & { title: string; dot: string }) {
  return (
    <section aria-label={title} className="min-w-0 rounded-xl border bg-muted/45 p-2">
      <h3 className="flex items-center gap-2 px-1.5 pt-1 pb-3 text-sm font-semibold">
        <span aria-hidden className={cn("size-2 rounded-full", dot)} />
        {title}
        <span className="ml-auto rounded-md border bg-card px-2 py-0.5 text-xs tabular-nums">
          {rows.length}
        </span>
      </h3>
      <div className="max-h-[min(64dvh,38rem)] space-y-2 overflow-y-auto p-0.5">
        {rows.map((row) => (
          <button
            type="button"
            id={`prospect-${row.id}`}
            key={row.id}
            onClick={() => onOpen(row.id)}
            aria-haspopup="dialog"
            className="group block w-full scroll-mt-24 space-y-2 rounded-lg border bg-card p-3 text-left shadow-sm transition-colors [overflow-wrap:anywhere] hover:border-teal-500 focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="text-sm leading-snug font-semibold">{row.company}</span>
              <ChevronRight
                aria-hidden
                className="shrink-0 text-muted-foreground group-hover:text-teal-600"
                size={16}
              />
            </span>
            <span className="block text-xs">{row.name || row.email}</span>
            <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {sources(row)}
              {(row.stage === "sending" || row.amount !== null || title === "Closed") && (
                <Stage row={row} />
              )}
            </span>
            <span
              className={cn(
                "line-clamp-3 text-xs leading-relaxed",
                !row.nextStep && "text-muted-foreground",
              )}
            >
              {row.nextStep || row.topic}
            </span>
            <span className="block border-t pt-2">
              <Dates row={row} today={today} />
            </span>
          </button>
        ))}
        {!rows.length && (
          <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
            No prospects
          </p>
        )}
      </div>
    </section>
  );
}

function Board({ rows, today, onOpen, filtered }: BoardProps & { filtered: boolean }) {
  function lane(title: string, dot: string, ...statuses: Prospect["stage"][]) {
    const matches = rows.filter((row) => statuses.includes(row.stage));
    if (!matches.length && filtered) return null;
    return <Lane title={title} dot={dot} rows={matches} today={today} onOpen={onOpen} />;
  }
  const booked = lane("Booked", "bg-emerald-600", "booked");
  const paused = lane("Paused", "bg-amber-500", "paused");
  const closed = lane("Closed", "bg-slate-500", "closed", "declined", "opted_out");
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] items-start gap-3">
      {lane("Replied", "bg-teal-500", "replied")}
      {lane("Proposal", "bg-sky-500", "proposal")}
      {lane("Contacted", "bg-indigo-500", "contacted", "sending")}
      {(booked || paused || closed) && (
        <div className="min-w-0 space-y-3">
          {booked}
          {paused}
          {closed}
        </div>
      )}
    </div>
  );
}

export function Outreach({ rows }: { rows: Prospect[] }) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const [channel, setChannel] = useState("");
  const [board, setBoard] = useState(true);
  const [selected, setSelected] = useState("");
  const lead = rows.find((row) => row.id === selected);
  useEffect(() => {
    const readHash = () =>
      setSelected(/^#prospect-([a-z0-9-]+)$/.exec(window.location.hash)?.[1] ?? "");
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  function selectLead(id: string) {
    window.history.replaceState(window.history.state, "", id ? `#prospect-${id}` : "#outreach");
    setSelected(id);
  }

  const today = dateKey.format(new Date());
  const ordered = [...rows].sort(
    (a, b) =>
      (a.review ?? "9999-12-31").localeCompare(b.review ?? "9999-12-31", "en-US") ||
      (nextDate(a) ?? "9999-12-31").localeCompare(nextDate(b) ?? "9999-12-31", "en-US") ||
      a.company.localeCompare(b.company, "en-US"),
  );
  const scheduled = rows.filter(nextDate);
  const first = scheduled.map((row) => row.due!).sort()[0];
  const reviews = ordered.filter((row) => row.review);
  const due = reviews.filter((row) => row.review! <= today).length;
  const match = query.trim().toLowerCase();
  const filtered = Boolean(stage || channel || match);
  const visible = ordered.filter((row) => {
    if (stage === "reviews") {
      if (!row.review) return false;
    } else if (stage === "due") {
      if (!row.review || row.review > today) return false;
    } else if (stage === "scheduled" ? !nextDate(row) : stage && row.stage !== stage) return false;
    if (channel && !row.events.some((event) => event.channel === channel)) return false;
    return (
      !match ||
      [
        row.company,
        row.name,
        row.email,
        row.topic,
        row.note,
        row.nextStep ?? "",
        ...row.events.map((e) => `${e.subject ?? ""} ${e.body}`),
      ].some((text) => text.toLowerCase().includes(match))
    );
  });
  const toggle =
    "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm";
  const field = "h-10 min-w-0 rounded-lg border bg-card px-3 text-sm";
  return (
    <section id="outreach" aria-labelledby="outreach-title" className="scroll-mt-24 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="outreach-title" className="text-xl font-semibold">
            Sponsor outreach
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {rows.length} prospects · {scheduled.length} scheduled for follow-up
          </p>
        </div>
        <div
          role="group"
          aria-label="Outreach view"
          className="flex rounded-lg border bg-muted p-1"
        >
          <button
            type="button"
            className={toggle}
            aria-pressed={board}
            onClick={() => setBoard(true)}
          >
            <Columns3 aria-hidden size={16} /> Board
          </button>
          <button
            type="button"
            className={toggle}
            aria-pressed={!board}
            onClick={() => setBoard(false)}
          >
            <List aria-hidden size={16} /> List
          </button>
        </div>
      </header>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          aria-pressed={stage === (due ? "due" : "reviews")}
          onClick={() => {
            const filter = due ? "due" : "reviews";
            setStage(stage === filter ? "" : filter);
          }}
          className={cn(
            "flex items-center gap-3 rounded-xl border p-3 text-left text-sm hover:border-teal-600 aria-pressed:ring-2 aria-pressed:ring-teal-600",
            due ? "border-amber-500/40 bg-amber-500/10" : "border-teal-500/30 bg-teal-500/5",
          )}
        >
          <Bell aria-hidden size={18} className="shrink-0" />
          <span className="grow">
            <span className="block font-semibold">
              {due ? `${due} due for review` : `Personal reminders · ${reviews.length}`}
            </span>
            <span className="block text-xs text-muted-foreground">
              {reviews[0]?.review
                ? `Review · ${dateLabel(reviews[0].review, today)} ET`
                : "Set a review date on a prospect"}{" "}
              · No message sent
            </span>
          </span>
          <ChevronRight aria-hidden size={16} />
        </button>
        <button
          type="button"
          className="flex items-center gap-3 rounded-xl border bg-card p-3 text-left text-sm hover:border-sky-600 aria-pressed:ring-2 aria-pressed:ring-sky-600"
          aria-pressed={stage === "scheduled"}
          onClick={() => setStage(stage === "scheduled" ? "" : "scheduled")}
        >
          <CalendarClock
            aria-hidden
            size={18}
            className="shrink-0 text-sky-700 dark:text-sky-300"
          />
          <span className="grow">
            <span className="block font-semibold">Scheduled follow-ups</span>
            <span className="block text-xs text-muted-foreground">
              {first ? `Earliest · ${dateLabel(first, today)} ET` : "No follow-up scheduled"}
            </span>
          </span>
          <ChevronRight aria-hidden size={16} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative col-span-2 min-w-0 sm:col-auto">
          <span className="sr-only">Search prospects and messages</span>
          <Search aria-hidden size={16} className="absolute top-3 left-3 text-muted-foreground" />
          <input
            id="outreach-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search prospects and messages"
            className={cn(field, "w-full pl-9")}
          />
        </label>
        <select
          aria-label="Outreach stage"
          className={field}
          value={stage}
          onChange={(e) => setStage(e.target.value)}
        >
          <option value="">All stages</option>
          <option value="due">Due for review</option>
          <option value="reviews">Personal reminders</option>
          <option value="scheduled">Scheduled follow-ups</option>
          {Object.entries(stages).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Outreach channel"
          className={field}
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
        >
          <option value="">All channels</option>
          {Object.entries(channels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span role="status">
          {visible.length} of {rows.length} prospects
        </span>
        {filtered ? (
          <button
            type="button"
            className="font-medium text-primary underline"
            onClick={() => {
              setQuery("");
              setStage("");
              setChannel("");
            }}
          >
            Clear filters
          </button>
        ) : (
          <span>Open a prospect to change stage, plan a review or log a message.</span>
        )}
      </div>
      {!visible.length ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          {rows.length ? "No prospects match these filters." : "No outreach recorded yet."}
        </p>
      ) : board ? (
        <Board rows={visible} today={today} filtered={filtered} onOpen={selectLead} />
      ) : (
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          {visible.map((row) => (
            <ProspectRow row={row} today={today} key={row.id} />
          ))}
        </div>
      )}
      {lead && <LeadDialog key={lead.id} row={lead} onClose={() => selectLead("")} />}
    </section>
  );
}
