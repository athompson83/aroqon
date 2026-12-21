"use client";

import { useState } from "react";
import { ArrowUpRight, CalendarClock, ChevronDown, Paperclip, Search } from "lucide-react";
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

function ProspectRow({ row, today }: { row: Prospect; today: string }) {
  const due = nextDate(row);
  const sources = [...new Set(row.events.map((entry) => channels[entry.channel]))];
  return (
    <details
      id={`prospect-${row.id}`}
      className="group/prospect scroll-mt-24 bg-card [overflow-wrap:anywhere] open:ring-1 open:ring-inset open:ring-teal-600/50"
    >
      <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 p-4 hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_1rem] [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{row.company}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{row.topic}</span>
        </span>
        <span className="col-start-1 row-start-2 text-xs sm:col-auto sm:row-auto">
          <span className="block font-medium">{row.name || row.email}</span>
          <span className="mt-0.5 block text-muted-foreground">{sources.join(" + ")}</span>
        </span>
        <span className="col-start-2 row-start-1 text-right sm:col-auto sm:row-auto">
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
          <span className="mt-1 block text-xs text-muted-foreground">
            {due ? (
              <time
                dateTime={due}
                className={due <= today ? "font-semibold text-amber-800 dark:text-amber-200" : ""}
              >
                {due === today
                  ? "Due today"
                  : `${due < today ? "Overdue" : "Due"} · ${calendar.format(new Date(due))}`}
              </time>
            ) : (
              "No follow-up scheduled"
            )}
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

export function Outreach({ rows }: { rows: Prospect[] }) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const [channel, setChannel] = useState("");
  const today = dateKey.format(new Date());
  const ordered = [...rows].sort(
    (a, b) =>
      (nextDate(a) ?? "9999-12-31").localeCompare(nextDate(b) ?? "9999-12-31", "en-US") ||
      a.company.localeCompare(b.company, "en-US"),
  );
  const scheduled = ordered.filter(nextDate);
  const first = scheduled[0]?.due;
  const match = query.trim().toLowerCase();
  const visible = ordered.filter((row) => {
    if (stage === "scheduled" ? !nextDate(row) : stage && row.stage !== stage) return false;
    if (channel && !row.events.some((event) => event.channel === channel)) return false;
    return (
      !match ||
      [
        row.company,
        row.name,
        row.email,
        row.topic,
        row.note,
        ...row.events.map((e) => `${e.subject ?? ""} ${e.body}`),
      ].some((text) => text.toLowerCase().includes(match))
    );
  });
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
        {first && (
          <div className="flex items-center gap-2 rounded-xl border border-teal-500/30 bg-teal-500/5 px-3 py-2 text-sm font-medium">
            <CalendarClock aria-hidden size={17} className="text-teal-700 dark:text-teal-300" />
            {first < today ? "Earliest overdue" : "Next follow-up"}
            <time dateTime={first}>{calendar.format(new Date(first))} ET</time>
          </div>
        )}
      </header>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative col-span-2 sm:col-auto">
          <span className="sr-only">Search prospects and messages</span>
          <Search aria-hidden size={16} className="absolute top-3 left-3 text-muted-foreground" />
          <input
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
      <div className="divide-y overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/60 px-4 py-2 text-xs text-muted-foreground">
          <span role="status">
            {visible.length} of {rows.length} prospects
          </span>
          {stage || channel || query ? (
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
            <span>Open a prospect for messages and follow-up controls</span>
          )}
        </div>
        {visible.map((row) => (
          <ProspectRow row={row} today={today} key={row.id} />
        ))}
        {!visible.length && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {rows.length ? "No prospects match these filters." : "No outreach recorded yet."}
          </p>
        )}
      </div>
    </section>
  );
}
