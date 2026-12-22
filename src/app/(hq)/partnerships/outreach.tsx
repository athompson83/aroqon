"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  Columns3,
  ChevronRight,
  Table2,
  FileText,
  X,
  CalendarClock,
  CalendarDays,
  Paperclip,
  RefreshCw,
  Search,
} from "lucide-react";
import * as Tabs from "@radix-ui/react-tabs";
import { LeadFiles } from "./lead-files";
import { MeetingBrief } from "./meeting-brief";
import { PipelineTable } from "./pipeline-table";
import type { Prospect } from "@/lib/outreach";
import { syncState } from "@/lib/calendar-sync";
import { cn } from "@/lib/utils";
import { OutreachCalendar } from "./outreach-calendar";
import { meetingTime, type ScheduleDraft } from "@/lib/outreach-calendar";
import { OutreachControls } from "./outreach-controls";

type Entry = Prospect["events"][number];
const stages: Record<Prospect["stage"], string> = {
  contacted: "Contacted",
  proposal: "Proposal",
  meeting: "Meeting set",
  negotiating: "Negotiating",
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
      {row.meeting && row.stage !== "opted_out" && (
        <time
          dateTime={row.meeting.date + "T" + row.meeting.start}
          className="block font-semibold text-violet-800 dark:text-violet-200"
        >
          Meeting · {calendar.format(new Date(row.meeting.date))} · {meetingTime(row.meeting)} ET
        </time>
      )}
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
          {row.review || row.meeting ? "Automatic follow-up off" : "No follow-up scheduled"}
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
        row.stage === "booked" || row.stage === "replied" || row.stage === "meeting"
          ? "bg-teal-500/15 text-teal-800 dark:text-teal-200"
          : row.stage === "proposal" || row.stage === "negotiating"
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

function LeadDialog({
  row,
  today,
  onClose,
  draft,
}: LeadProps & { onClose: () => void; draft?: ScheduleDraft }) {
  const defaultView = !draft && row.brief?.trim() ? "brief" : "tracking";
  const address = "#prospect-" + row.id;
  const [view, setView] = useState(() =>
    window.location.hash === address + "/files" ? "files" : defaultView,
  );
  useEffect(() => {
    function syncTab() {
      if (window.location.hash === address + "/files") setView("files");
      if (window.location.hash === address) setView(defaultView);
    }
    window.addEventListener("hashchange", syncTab);
    return () => window.removeEventListener("hashchange", syncTab);
  }, [address, defaultView]);
  function switchTab(value: string) {
    setView(value);
    window.history.replaceState(
      window.history.state,
      "",
      address + (value === "files" ? "/files" : ""),
    );
    dialog.current?.scrollTo({ top: 0 });
  }
  const tabStyle =
    "min-h-11 rounded-lg px-1 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-teal-600 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm sm:px-4 sm:text-sm";
  const panelStyle = "min-h-0 p-4 sm:p-6 focus-visible:outline-2 focus-visible:-outline-offset-2";
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);
  function dismiss() {
    dialog.current?.close();
    onClose();
    // A lead may appear several times in the agenda. Keep the native dialog's return focus.
    if (document.activeElement === document.body) {
      (
        document.getElementById(`prospect-${row.id}`) ?? document.getElementById("outreach-search")
      )?.focus({ preventScroll: true });
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="lead-title"
      className="lead-dialog m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-5xl overflow-y-auto overscroll-contain rounded-2xl border bg-card text-card-foreground shadow-2xl backdrop:bg-slate-950/50 [overflow-wrap:anywhere]"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <Tabs.Root value={view} onValueChange={switchTab} className="flex min-h-0 flex-col">
        <header className="shrink-0 border-b bg-card p-3 sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-3">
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
              <p className="mt-1 hidden text-xs text-muted-foreground sm:line-clamp-2">
                {row.topic}
              </p>
            </div>
            <div className="ml-auto hidden text-right sm:block">
              <Dates row={row} today={today} />
            </div>
            <button
              type="button"
              aria-label="Close prospect"
              className="shrink-0 rounded-lg border p-2.5 hover:bg-muted"
              onClick={dismiss}
            >
              <X size={18} aria-hidden />
            </button>
          </div>
          <div className="mt-2 sm:hidden">
            <Dates row={row} today={today} />
          </div>
          <Tabs.List
            aria-label="Prospect details"
            className="mt-3 grid grid-cols-[1fr_auto_1fr_1fr] rounded-xl bg-muted p-1 sm:grid-cols-4"
          >
            <Tabs.Trigger value="brief" className={tabStyle}>
              Brief
            </Tabs.Trigger>
            <Tabs.Trigger value="conversation" className={tabStyle}>
              <span className="hidden sm:inline">Conversation</span>
              <span className="sm:hidden">Chat</span> ({row.events.length})
            </Tabs.Trigger>
            <Tabs.Trigger value="files" className={tabStyle}>
              Files
            </Tabs.Trigger>
            <Tabs.Trigger value="tracking" className={tabStyle}>
              Tracking
            </Tabs.Trigger>
          </Tabs.List>
        </header>
        <Tabs.Content forceMount value="brief" hidden={view !== "brief"} className={panelStyle}>
          <MeetingBrief row={row} />
        </Tabs.Content>
        <Tabs.Content
          forceMount
          value="conversation"
          hidden={view !== "conversation"}
          className={panelStyle}
        >
          <Timeline row={row} />
        </Tabs.Content>
        <Tabs.Content forceMount value="files" hidden={view !== "files"} className={panelStyle}>
          <LeadFiles lead={row.id} active={view === "files"} />
        </Tabs.Content>
        <Tabs.Content
          forceMount
          value="tracking"
          hidden={view !== "tracking"}
          className={panelStyle}
        >
          <OutreachControls row={row} draft={draft} />
        </Tabs.Content>
      </Tabs.Root>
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
              {row.brief?.trim() && (
                <span className="inline-flex items-center gap-1 rounded-md bg-teal-500/10 px-2 py-1 text-xs font-medium text-teal-800 dark:text-teal-200">
                  <FileText size={13} aria-hidden /> Brief ready
                </span>
              )}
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
  const meeting = lane("Meeting set", "bg-cyan-500", "meeting");
  const proposal = lane("Proposal", "bg-sky-500", "proposal");
  const negotiating = lane("Negotiating", "bg-purple-500", "negotiating");
  const booked = lane("Booked", "bg-emerald-600", "booked");
  const paused = lane("Paused", "bg-amber-500", "paused");
  const closed = lane("Closed", "bg-slate-500", "closed", "declined", "opted_out");
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] items-start gap-3">
      {lane("Replied", "bg-teal-500", "replied")}
      {(meeting || proposal || negotiating) && (
        <div className="min-w-0 space-y-3">
          {meeting}
          {proposal}
          {negotiating}
        </div>
      )}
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

function CalendarSyncLink({ rows }: { rows: Prospect[] }) {
  const counts = { linked: 0, pending: 0 };
  for (const row of rows) {
    if (!row.meeting) continue;
    const state = syncState(row);
    if (state === "linked" || state === "pending") counts[state]++;
  }
  return (
    <Link
      href="/partnerships/sync"
      className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-teal-500/30 bg-teal-500/5 px-2.5 py-1 font-medium text-teal-800 tabular-nums transition-colors hover:border-teal-500 hover:bg-teal-500/10 focus-visible:outline-2 focus-visible:outline-teal-600 dark:text-teal-200"
    >
      <RefreshCw aria-hidden size={14} className="shrink-0" />
      <span>
        Google Calendar · {counts.linked} linked · {counts.pending} pending
      </span>
      <ChevronRight aria-hidden size={14} className="shrink-0" />
    </Link>
  );
}

export function Outreach({ rows }: { rows: Prospect[] }) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const [channel, setChannel] = useState("");
  const [view, setView] = useState<"table" | "kanban" | "calendar">("table");
  const [draft, setDraft] = useState<ScheduleDraft>();
  const isCalendar = view === "calendar";
  const [selected, setSelected] = useState("");
  const lead = rows.find((row) => row.id === selected);
  useEffect(() => {
    const readHash = () => {
      const hash = window.location.hash;
      if (hash === "#calendar") {
        setView("calendar");
        document.getElementById("outreach")?.scrollIntoView({ block: "start" });
      } else if (hash === "#outreach") setView("table");
      setDraft(undefined);
      setSelected(/^#prospect-([a-z0-9-]+)(?:\/files)?$/.exec(hash)?.[1] ?? "");
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  function changeView(next: typeof view) {
    setView(next);
    window.history.replaceState(
      window.history.state,
      "",
      next === "calendar" ? "#calendar" : "#outreach",
    );
  }
  function selectLead(id: string, plan?: ScheduleDraft) {
    setDraft(plan);
    window.history.replaceState(
      window.history.state,
      "",
      id ? `#prospect-${id}` : isCalendar ? "#calendar" : "#outreach",
    );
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
    if (stage === "briefs") {
      if (!row.brief?.trim()) return false;
    } else if (stage === "reviews") {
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
        row.brief ?? "",
        ...row.events.map((e) => `${e.subject ?? ""} ${e.body}`),
      ].some((text) => text.toLowerCase().includes(match))
    );
  });
  const toggle =
    "flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs sm:px-3 sm:text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm";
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
          className="flex max-w-full flex-wrap rounded-lg border bg-muted p-1"
        >
          <button
            type="button"
            className={toggle}
            aria-pressed={view === "table"}
            onClick={() => changeView("table")}
          >
            <Table2 aria-hidden size={16} /> Table
          </button>
          <button
            type="button"
            className={toggle}
            aria-pressed={view === "kanban"}
            onClick={() => changeView("kanban")}
          >
            <Columns3 aria-hidden size={16} /> Kanban
          </button>
          <button
            type="button"
            className={toggle}
            aria-pressed={isCalendar}
            onClick={() => changeView("calendar")}
          >
            <CalendarDays aria-hidden size={16} /> Calendar
          </button>
        </div>
      </header>
      <div hidden={isCalendar} className="grid gap-2 sm:grid-cols-2">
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
          <option value="briefs">Meeting briefs</option>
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span role="status">
            {visible.length} of {rows.length} prospects
          </span>
          {isCalendar && <span>All dates and times are Eastern.</span>}
        </div>
        {filtered && (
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
        )}
        {isCalendar ? (
          <CalendarSyncLink rows={rows} />
        ) : (
          !filtered && (
            <span>Open a prospect for the meeting brief, conversation and tracking.</span>
          )
        )}
      </div>
      {!visible.length && (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          {rows.length ? "No prospects match these filters." : "No outreach recorded yet."}
        </p>
      )}
      {isCalendar ? (
        <OutreachCalendar
          scope={JSON.stringify([stage, channel, match])}
          rows={visible}
          today={today}
          onOpen={selectLead}
          filtered={filtered}
          only={
            stage === "scheduled"
              ? "automatic"
              : stage === "reviews" || stage === "due"
                ? "review"
                : undefined
          }
        />
      ) : view === "kanban" ? (
        visible.length > 0 && (
          <Board rows={visible} today={today} filtered={filtered} onOpen={selectLead} />
        )
      ) : (
        <PipelineTable rows={visible} today={today} onOpen={selectLead} />
      )}
      {lead && (
        <LeadDialog
          key={lead.id}
          row={lead}
          today={today}
          draft={draft?.revision === lead.revision ? draft : undefined}
          onClose={() => selectLead("")}
        />
      )}
    </section>
  );
}
