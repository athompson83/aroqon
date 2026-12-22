"use client";
import { useState, useTransition } from "react";
import { ArrowUpRight } from "lucide-react";
import type { ScheduleDraft } from "@/lib/outreach-calendar";
import {
  canReserve,
  easternDay,
  eligible,
  finished,
  followups,
  limit,
  target,
  type Prospect,
} from "@/lib/outreach";
import { outreachAction } from "./outreach-actions";

const field =
  "mt-1.5 block min-h-10 min-w-0 w-full max-w-full rounded-lg border bg-background px-3 py-2 text-sm";
const button =
  "rounded-lg border bg-background hover:bg-muted px-3 py-2 text-sm font-medium disabled:opacity-50";
function useSave() {
  const [busy, start] = useTransition();
  const [status, say] = useState("");
  function save(value: unknown, success: (n: number) => string) {
    if (busy) return;
    say("Saving…");
    start(async () => {
      try {
        const r = await outreachAction(value);
        say(r.ok ? success(r.data) : r.error);
      } catch {
        say("Update unconfirmed. Check the record before retrying.");
      }
    });
  }
  return { save, busy, status, say };
}

export function ImportProspects() {
  const { save, busy, status, say } = useSave();
  return (
    <details className="rounded-xl border bg-card px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">Import outreach history</summary>
      <p className="my-3 text-muted-foreground">
        Add new prospects from a JSON array. Existing records are skipped. Importing never sends a
        message.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          try {
            const input = JSON.parse(String(new FormData(form).get("records")));
            if (!Array.isArray(input)) throw new Error();
            save(input, (n) => {
              form.reset();
              return n + " added · " + (input.length - n) + " skipped";
            });
          } catch {
            say("Provide a valid JSON array of prospects.");
          }
        }}
      >
        <textarea
          name="records"
          aria-label="Private outreach records"
          className={field}
          rows={4}
          maxLength={450000}
          required
          spellCheck={false}
        />
        <button disabled={busy} className={button}>
          Import privately
        </button>
        <span role="status" className="ml-3">
          {status}
        </span>
      </form>
    </details>
  );
}

export function OutreachControls({ row, draft }: { row: Prospect; draft?: ScheduleDraft }) {
  const { save, busy, status, say } = useSave();
  const rev = { id: row.id, revision: row.revision };
  const active = row.stage === "sending";
  const today = easternDay(new Date());
  const cap = limit(row);
  return (
    <div className="space-y-3 border-t pt-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-medium">
          Follow-ups · {followups(row)} of {cap} sent
        </h4>
        {canReserve(row, today) && (
          <button
            className={button}
            disabled={busy}
            onClick={() =>
              save(
                { ...rev, mode: "reserve" },
                () => "Reserved for follow-up. No message sent by HQ.",
              )
            }
          >
            Reserve follow-up
          </button>
        )}
      </div>
      {active && (
        <p className="rounded-md bg-amber-500/10 p-3">
          Reserved. Check the original thread before sending. Log the confirmed message below or
          pause for review if delivery is uncertain.
        </p>
      )}
      <TrackingForm key={row.revision} row={row} save={save} busy={busy} draft={draft} />
      {status && (
        <p role="status" className="font-medium">
          {status}
        </p>
      )}
      <details>
        <summary className="cursor-pointer font-medium text-teal-700 dark:text-teal-200">
          Log a message
        </summary>
        <form
          key={row.revision}
          className="mt-3 grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const raw = String(f.get("time") || "").trim();
            if (raw && !/(Z|[+-]\d\d:\d\d)$/.test(raw)) {
              say("Include Z or a UTC offset in the timestamp.");
              return;
            }
            const event = {
              channel: f.get("channel"),
              kind: f.get("kind"),
              id: f.get("external") || crypto.randomUUID(),
              at: raw || new Date().toISOString(),
              subject: f.get("subject") || undefined,
              body: f.get("body"),
              link: f.get("link") || undefined,
            };
            save({ ...rev, mode: "log", event }, () => "Message logged.");
          }}
        >
          <label>
            Channel
            <select name="channel" defaultValue={target(row)?.channel} className={field}>
              <option value="gmail">Gmail</option>
              <option value="linkedin">LinkedIn</option>
              <option value="resend">Resend</option>
            </select>
          </label>
          <label>
            Message type
            <select name="kind" className={field} defaultValue={active ? "followup" : "reply"}>
              {active && <option value="followup">Confirmed follow-up</option>}
              <option value="reply">Reply received</option>
              <option value="auto_reply">Automatic reply</option>
              <option value="opt_out">Opt-out</option>
              <option value="bounce">Delivery failure</option>
              <option value="ack">Sent acknowledgment</option>
            </select>
          </label>
          <label>
            Message ID
            <input className={field} name="external" maxLength={500} />
          </label>
          <label>
            Timestamp with offset
            <input name="time" className={field} placeholder="ISO 8601 · defaults to now" />
          </label>
          <label>
            Subject
            <input name="subject" maxLength={500} className={field} />
          </label>
          <label>
            Original thread URL
            <input name="link" type="url" className={field} />
          </label>
          <label className="sm:col-span-2">
            Message text
            <textarea className={field} required name="body" rows={4} maxLength={16000} />
          </label>
          <button className={button + " justify-self-start"} disabled={busy}>
            Log privately
          </button>
        </form>
      </details>
      <p className="text-xs text-muted-foreground">
        Logging a message does not send it. A reply or delivery failure stops scheduled follow-ups.
      </p>
    </div>
  );
}

function TrackingForm({
  row,
  save,
  busy,
  draft,
}: {
  row: Prospect;
  save: ReturnType<typeof useSave>["save"];
  busy: boolean;
  draft?: ScheduleDraft;
}) {
  const active = row.stage === "sending";
  const rev = { id: row.id, revision: row.revision };
  const [stage, setStage] = useState<Prospect["stage"]>(active ? "paused" : row.stage);
  const [meeting, setMeeting] = useState<Prospect["meeting"]>(
    draft?.kind === "meeting" ? { start: "", ...row.meeting, date: draft.day } : row.meeting,
  );
  const invalidEnd = !!(meeting?.start && meeting.end && meeting.end <= meeting.start);
  const automatic = !active && eligible(row) && (stage === "contacted" || stage === "proposal");
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (invalidEnd) return;
        const f = new FormData(e.currentTarget);
        save(
          {
            ...rev,
            mode: "edit",
            email: String(f.get("email") ?? "").trim() || undefined,
            stage: f.get("stage"),
            due: automatic ? f.get("due") || null : null,
            review: finished(stage) ? null : f.get("review") || null,
            meeting,
            nextStep: f.get("nextStep"),
            brief: f.get("brief"),
            note: f.get("note"),
          },
          () => "Tracking updated.",
        );
      }}
    >
      <label>
        Stage
        <select
          name="stage"
          className={field}
          value={stage}
          onChange={(e) => setStage(e.target.value as Prospect["stage"])}
        >
          {row.stage !== "opted_out" && (
            <>
              <option value="contacted">Contacted</option>
              <option value="proposal">Proposal</option>
              <option value="replied">Replied</option>
              <option value="meeting">Meeting set</option>
              <option value="negotiating">Negotiating</option>
              <option value="paused">Paused</option>
              <option value="booked">Booked</option>
              <option value="declined">Declined</option>
              <option value="closed">Closed</option>
            </>
          )}
          <option value="opted_out">Opted out (permanent)</option>
        </select>
      </label>
      <label className="min-w-0">
        Personal reminder · Eastern
        <input
          type="date"
          name="review"
          className={field}
          disabled={finished(stage)}
          defaultValue={draft?.kind === "review" ? draft.day : (row.review ?? "")}
        />
      </label>
      {draft && (
        <p className="rounded-lg bg-teal-500/10 p-3 text-xs sm:col-span-2">
          {draft.kind === "meeting" ? "Meeting date" : "Reminder date"} filled from Calendar. Review
          the details and select Save tracking to confirm.
        </p>
      )}
      {stage === "opted_out" && row.stage !== "opted_out" && (
        <label className="flex items-center gap-2 sm:col-span-2">
          <input required type="checkbox" /> Confirm permanent opt-out
        </label>
      )}
      {(row.email || (!active && stage !== "opted_out")) && (
        <label className="min-w-0 sm:col-span-2">
          Contact email
          <input
            className={field + " read-only:bg-muted/50"}
            type="email"
            name={row.email ? undefined : "email"}
            defaultValue={row.email}
            readOnly={!!row.email}
            maxLength={254}
            autoComplete="off"
            spellCheck={false}
            placeholder="Optional"
          />
          {!row.email && (
            <span className="mt-1 block text-xs text-muted-foreground">
              Use the address this contact uses for meetings. Saving locks the address and sends no
              invitation.
            </span>
          )}
        </label>
      )}
      <fieldset
        disabled={busy || active}
        className="min-w-0 rounded-xl border bg-muted/30 px-3 pb-3 sm:col-span-2"
      >
        <legend className="px-1 text-sm font-medium">Meeting · Eastern time</legend>
        {meeting && (
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="col-span-2 min-w-0 sm:col-span-1">
              Meeting date
              <input
                className={field}
                type="date"
                required
                value={meeting.date}
                onChange={(e) => setMeeting({ ...meeting, date: e.target.value })}
              />
            </label>
            <label className="min-w-0">
              Start time
              <input
                className={field}
                type="time"
                required
                value={meeting.start}
                onChange={(e) => setMeeting({ ...meeting, start: e.target.value })}
              />
            </label>
            <label className="min-w-0">
              End time (optional)
              <input
                className={field}
                type="time"
                aria-invalid={invalidEnd}
                value={meeting.end ?? ""}
                onChange={(e) => setMeeting({ ...meeting, end: e.target.value || undefined })}
              />
            </label>
          </div>
        )}
        {invalidEnd && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            Choose an end time after the start time on the same day.
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex-1 basis-64 text-xs leading-relaxed text-muted-foreground">
            <p>
              {active
                ? "Finish the reserved follow-up before editing the meeting."
                : row.meeting && !meeting
                  ? "Save tracking to clear this meeting in HQ. The Google Calendar event will stay on your calendar."
                  : "Google Calendar matches organizers and guests by contact email. New HQ meetings are private and default to 20 minutes. Existing guests receive reschedule updates. Reminders stay in HQ."}
            </p>
            {row.google?.url && (
              <a
                className="mt-1 inline-flex min-h-6 items-center gap-1 font-medium text-primary underline underline-offset-2"
                href={row.google.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open in Google Calendar <ArrowUpRight aria-hidden size={14} />
              </a>
            )}
          </div>
          <button
            type="button"
            className={button}
            onClick={() => setMeeting(meeting ? null : (row.meeting ?? { date: "", start: "" }))}
          >
            {meeting
              ? "Clear meeting"
              : row.meeting
                ? "Restore meeting"
                : row.google?.eventId
                  ? "Reschedule linked meeting"
                  : "Add meeting"}
          </button>
        </div>
      </fieldset>
      <label className="sm:col-span-2">
        Next step
        <textarea
          name="nextStep"
          className={field}
          rows={2}
          maxLength={600}
          placeholder="What needs to happen next?"
          defaultValue={row.nextStep ?? ""}
        />
      </label>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        {finished(stage)
          ? "Saving this stage clears the personal reminder and automatic follow-up."
          : "Personal reminders appear on your board. They never send a message."}
      </p>
      {automatic ? (
        <label className="min-w-0 sm:col-span-2">
          Automatic follow-up · Eastern
          <input type="date" name="due" className={field} defaultValue={row.due ?? ""} />
          <span className="mt-1 block text-xs text-muted-foreground">
            Leave blank to keep automatic outreach off.
          </span>
        </label>
      ) : (
        <p className="text-xs font-medium text-teal-800 dark:text-teal-200 sm:col-span-2">
          {row.due
            ? "Saving this stage will stop automatic follow-ups."
            : "Automatic follow-ups are off."}
        </p>
      )}
      <label className="sm:col-span-2">
        Private notes
        <textarea className={field} rows={2} maxLength={4000} name="note" defaultValue={row.note} />
      </label>
      <details className="rounded-lg border bg-muted/30 p-3 sm:col-span-2">
        <summary className="cursor-pointer font-medium">Edit meeting brief</summary>
        <label className="mt-2 block">
          Research and talking points
          <textarea
            className={field}
            name="brief"
            rows={10}
            maxLength={6500}
            defaultValue={row.brief ?? ""}
          />
        </label>
        <p className="mt-1 text-xs text-muted-foreground">
          Use a separate line for each point. Start headings with ## and put each source URL on its
          own line.
        </p>
      </details>
      <button
        className="min-h-10 justify-self-start rounded-lg bg-teal-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
        disabled={busy || invalidEnd}
      >
        Save tracking
      </button>
    </form>
  );
}
