"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveAppReading } from "@/lib/actions";
import type { Reading } from "@/lib/app-portfolio";

export function Update({ apps, close }: { apps: Reading[]; close: () => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const example = {
    observedAt: "YYYY-MM-DDTHH:mm:ssZ",
    apps: [
      {
        id: "Apple app ID",
        team: "Team UUID from TestFlight",
        name: "App name",
        version: "1.0",
        state: "Prepare for Submission",
        selected: null,
        builds: [
          {
            version: "1.0",
            number: "1",
            status: "Ready to Submit",
            days: 90,
            group: true,
            invites: 1,
            installs: null,
            sessions: null,
            crashes: null,
            feedback: null,
          },
        ],
        store: null,
      },
    ],
  };

  function save() {
    setNote("");
    start(async () => {
      try {
        const result = await saveAppReading(text);
        if (!result.ok) return setNote(result.error);
        setText("");
        setNote("Snapshot saved. " + result.data + " apps in HQ.");
        router.refresh();
      } catch {
        setNote("Save unconfirmed. Refresh and check the app timestamps before trying again.");
      }
    });
  }

  return (
    <div className="space-y-4 p-5 text-sm sm:p-7">
      <h2 className="text-xl font-semibold" id="update-title">
        Update app data
      </h2>
      <p>
        Paste verified App Store Connect readings for one or more apps. HQ updates matching Apple
        IDs and keeps the other apps. This does not change anything at Apple.
      </p>
      <details className="rounded-lg border bg-muted/40 p-3">
        <summary className="cursor-pointer font-medium">Format and current readings</summary>
        <div className="mt-3 space-y-3">
          <p>
            Use an ISO timestamp with time zone. Copy the distribution state, version and selected
            build number as text. Use null if no build is selected. List recent TestFlight builds
            newest first, including evidence of distribution for new apps. Use the days remaining at
            observation, a boolean for group assignment, and null for every unavailable number.
            Sessions cover seven days.
          </p>
          <pre className="max-h-56 overflow-auto rounded-lg bg-card p-3 text-xs">
            {JSON.stringify(example, null, 2)}
          </pre>
          <p>
            For a complete seven-day App Analytics window, store accepts end (YYYY-MM-DD),
            downloads, proceedsUSD, activeDevices and crashes. Leave unavailable fields null.
          </p>
          {apps.length > 0 && (
            <label className="block">
              Current readings, including each app’s observation time
              <textarea
                className="mt-2 block h-32 w-full rounded border bg-card p-2 font-mono text-xs"
                readOnly
                value={JSON.stringify(apps, null, 2)}
              />
            </label>
          )}
        </div>
      </details>
      <label className="block font-medium">
        App Store Connect JSON
        <textarea
          className="mt-2 block h-40 w-full rounded-lg border bg-background p-3 font-mono text-xs font-normal"
          value={text}
          disabled={pending}
          maxLength={300000}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setNote("");
          }}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Aggregate data only. Leave out tester names, contact details and credentials.
      </p>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className="mr-auto basis-full empty:hidden" role="status">
          {note}
        </p>
        <button type="button" className="rounded-lg border px-4 py-2" onClick={close}>
          Close
        </button>
        <button
          type="button"
          disabled={pending || !text.trim()}
          onClick={save}
          className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save readings"}
        </button>
      </div>
    </div>
  );
}
