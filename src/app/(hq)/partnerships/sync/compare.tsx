"use client";
import { useState } from "react";
import { syncMeeting } from "./actions";

export function Compare() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  return (
    <details className="rounded-xl border bg-card p-4">
      <summary className="cursor-pointer text-sm font-medium">Advanced reconciliation</summary>
      <form
        className="mt-4 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget;
          const data = new FormData(form);
          let input: unknown;
          try {
            input = JSON.parse(String(data.get("snapshot")));
          } catch {
            setResult({ ok: false, message: "Enter a valid calendar record." });
            return;
          }
          setResult(undefined);
          setBusy(true);
          try {
            const r = await syncMeeting(input);
            setResult({ ok: r.ok, message: r.ok ? r.data : r.error });
            if (r.ok) form.reset();
          } catch {
            setResult({
              ok: false,
              message: "Unconfirmed. Reload both calendars before taking action.",
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-xs leading-relaxed text-muted-foreground">
          For the calendar sync workflow. Use the current prospect revision and verified primary
          calendar events only. This step can update a meeting in HQ or reserve one Google write. A
          reservation alone sends nothing.
        </p>
        <details className="rounded-lg bg-muted/50 p-3 text-xs leading-relaxed">
          <summary className="cursor-pointer font-medium">Record format</summary>
          <p className="mt-2">
            Use the prospect ID and current revision from Sync details or the directory. Include the
            linked event even if it moved. Use confirmed, nonrecurring events only. Enter timestamps
            with a UTC offset. Set owned only for an unlocked event you organize.
          </p>
          <pre className="my-2 whitespace-pre-wrap break-all">
            {JSON.stringify(
              {
                lead: "example",
                revision: 1,
                events: [
                  {
                    id: "example123",
                    summary: "Partnership: Example",
                    start: "2027-01-10T09:00:00-05:00",
                    end: "2027-01-10T09:20:00-05:00",
                    updated: "2027-01-01T14:00:00Z",
                    owned: true,
                    status: "confirmed",
                    recurring: false,
                  },
                ],
              },
              null,
              2,
            )}
          </pre>
          <p>
            Supply participants as an array of verified non-owner organizer and guest email
            addresses. Optional event fields include url for the Google event, contact for a
            verified matching participant email and key for the reservation UUID without the HQ-
            prefix. Do not include notes or descriptions. To reserve a write after checking for
            duplicates and conflicts, add reserve set to true beside lead. Use an empty events array
            only when there is no linked or matching event. After the write, verify the Google event
            and reconcile it at the new revision without reserve.
          </p>
        </details>
        <label className="block text-sm font-medium">
          Verified calendar record
          <textarea
            name="snapshot"
            maxLength={32000}
            required
            rows={4}
            onChange={() => setResult(undefined)}
            className="mt-1 w-full rounded-lg border bg-background p-3 font-mono text-xs"
            placeholder={'{"lead":"company","revision":1,"events":[…]}'}
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? "Comparing…" : "Reconcile meeting"}
        </button>
        {result && (
          <p
            role={result.ok ? "status" : "alert"}
            className={
              "break-words rounded-lg p-3 text-sm " +
              (result.ok ? "bg-teal-500/10" : "bg-amber-500/10")
            }
          >
            {result.message}
          </p>
        )}
      </form>
    </details>
  );
}
