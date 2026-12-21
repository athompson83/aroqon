"use client";
import { useState, useTransition } from "react";
import { canReserve, easternDay, followups, limit, target, type Prospect } from "@/lib/outreach";
import { outreachAction } from "./outreach-actions";

const field = "rounded-lg border bg-background px-3 py-2 text-sm w-full";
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

export function OutreachControls({ row }: { row: Prospect }) {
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
      <form
        key={row.revision}
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          save(
            {
              ...rev,
              mode: "edit",
              stage: f.get("stage"),
              due: f.get("due") || null,
              note: f.get("note"),
            },
            () => "Tracking updated.",
          );
        }}
      >
        <label>
          Stage
          <select name="stage" className={field} defaultValue={active ? "paused" : row.stage}>
            {row.stage !== "opted_out" && (
              <>
                <option value="contacted">Contacted</option>
                <option value="proposal">Proposal</option>
                <option value="replied">Replied</option>
                <option value="paused">Paused</option>
                <option value="booked">Booked</option>
                <option value="declined">Declined</option>
                <option value="closed">Closed</option>
              </>
            )}
            <option value="opted_out">Opted out (permanent)</option>
          </select>
        </label>
        <label>
          Follow-up date · Eastern
          <input type="date" name="due" className={field} defaultValue={row.due ?? ""} />
        </label>
        <label className="sm:col-span-2">
          Private notes
          <textarea
            className={field}
            rows={2}
            maxLength={4000}
            name="note"
            defaultValue={row.note}
          />
        </label>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Only Contacted and Proposal can have a follow-up date. Clear the date or choose Paused to
          stop outreach.
        </p>
        <button className={button + " justify-self-start"} disabled={busy}>
          Save tracking
        </button>
      </form>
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
        Saving here does not send a message. A reply or delivery failure stops scheduled follow-ups.
      </p>
      <p role="status" className="font-medium">
        {status}
      </p>
    </div>
  );
}
