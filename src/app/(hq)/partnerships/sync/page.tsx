import { ArrowLeft, ArrowUpRight, CalendarCheck2, Clock3, PauseCircle } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { readOutreach } from "@/lib/hq";
import { syncState } from "@/lib/calendar-sync";
import { meetingTime } from "@/lib/outreach-calendar";
import { finished, type Prospect } from "@/lib/outreach";
import { Compare } from "./compare";

export const dynamic = "force-dynamic";

const labels = {
  linked: {
    label: "Linked",
    icon: CalendarCheck2,
    style: "bg-teal-500/10 text-teal-800 dark:text-teal-300",
  },
  pending: {
    label: "Awaiting sync",
    icon: Clock3,
    style: "bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  paused: { label: "Paused", icon: PauseCircle, style: "bg-muted text-muted-foreground" },
};
const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
function MeetingCard({ row }: { row: Prospect }) {
  const status = syncState(row);
  if (status === "none") return null;
  const { label, icon: Icon, style } = labels[status];
  const g = row.google;
  return (
    <article className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={"/partnerships#prospect-" + row.id} className="font-semibold hover:underline">
            {row.company}
          </Link>
          <p className="mt-1 text-sm text-muted-foreground">
            {row.meeting
              ? date.format(new Date(row.meeting.date)) + " · " + meetingTime(row.meeting) + " ET"
              : "Cleared in HQ"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {g?.url && (
            <a
              href={g.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm font-medium hover:underline"
            >
              Open in Google <ArrowUpRight size={14} aria-hidden />
            </a>
          )}
          <span
            className={
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold " +
              style
            }
          >
            <Icon size={14} aria-hidden />
            {g?.pending && status !== "paused" ? "Verify Google write" : label}
          </span>
        </div>
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">Sync details for {row.company}</summary>
        <div className="mt-2 space-y-1 break-words rounded-lg bg-muted/50 p-3 font-mono">
          <p>
            {row.id} · revision {row.revision} · {row.email || row.name}
          </p>
          {row.meeting && (
            <p>
              HQ · {row.meeting.date} {row.meeting.start} – {row.meeting.end ?? "20 min"} ET
            </p>
          )}
          {g?.eventId && <p>Google event · {g.eventId}</p>}
          {g?.baseline && (
            <p>
              Last match · {g.baseline.start} – {g.baseline.end}
            </p>
          )}
          {g?.pending && (
            <p>
              Reserved · HQ-{g.pending.key} · {g.pending.at} · {g.pending.target.start} –{" "}
              {g.pending.target.end}
            </p>
          )}
          {!!g?.previous?.length && <p>Past events · {g.previous.join(", ")}</p>}
        </div>
      </details>
    </article>
  );
}

export default async function CalendarSync() {
  if (!(await isOwner())) redirect("/login");
  const rows = await readOutreach().catch(() => null);
  const active = rows
    ?.filter((r) => !finished(r.stage) && r.stage !== "sending" && r.stage !== "paused")
    .sort((a, b) => a.company.localeCompare(b.company));
  const tracking = rows
    ?.filter((r) => syncState(r) !== "none")
    .sort((a, b) => (a.meeting?.date ?? "z").localeCompare(b.meeting?.date ?? "z"));
  return (
    <section className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
      <Link
        href="/partnerships#calendar"
        className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:underline"
      >
        <ArrowLeft size={16} aria-hidden /> Partnerships calendar
      </Link>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Google Calendar sync</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Hourly checks compare meeting times with your primary Google Calendar. HQ uses Eastern
          time. Personal reminders and follow-ups stay in HQ.
        </p>
      </header>
      {!rows ? (
        <p role="alert">
          Prospects unavailable. Hold all calendar writes until the board is available.
        </p>
      ) : (
        <>
          <div className="divide-y rounded-2xl border bg-card">
            {tracking?.length ? (
              tracking.map((row) => <MeetingCard key={row.id} row={row} />)
            ) : (
              <p className="p-5 text-sm text-muted-foreground">No meetings scheduled yet.</p>
            )}
          </div>
          <div className="grid gap-4 text-sm leading-relaxed sm:grid-cols-2">
            <section className="space-y-2 rounded-xl bg-muted/50 p-4">
              <h2 className="font-semibold">Schedule in Google</h2>
              <p>
                Use <strong>Partnership: Company Name</strong> as the event title with the exact
                company listed in HQ. Schedule a single timed meeting on your primary calendar.
                After linking, you can rename or move it.
              </p>
            </section>
            <section className="space-y-2 rounded-xl bg-muted/50 p-4">
              <h2 className="font-semibold">Schedule in HQ</h2>
              <p>
                Save a meeting in Tracking. New events are private, with a 20-minute default. Moving
                a linked meeting you host updates existing guests. Clearing it here leaves Google
                unchanged.
              </p>
            </section>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            HQ tracks one current meeting per prospect. Conflicting edits, uncertain writes and
            multiple matches need review. Sync skips paused, closed, declined, opted-out and
            in-progress records.
          </p>
          <details className="rounded-xl border bg-card p-4">
            <summary className="cursor-pointer text-sm font-medium">
              Prospect directory · {active?.length}
            </summary>
            <ul className="mt-3 divide-y text-xs">
              {active?.map((row) => (
                <li key={row.id} className="flex flex-wrap justify-between gap-1 break-words py-2">
                  <span>
                    {row.company} · {row.name} {row.email}
                  </span>
                  <span className="text-muted-foreground">
                    {row.id} · revision {row.revision}
                  </span>
                </li>
              ))}
            </ul>
          </details>
          <Compare />
        </>
      )}
    </section>
  );
}
