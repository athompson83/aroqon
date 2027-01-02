"use client";
import { useState, useTransition } from "react";
import { runScrubsCheck } from "./check-scrubs";
import { checkDeliveryAction } from "@/lib/actions";
export function ScrubsCheck({ site }: { site?: string }) {
  const [busy, begin] = useTransition();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof runScrubsCheck>> | null>(null);
  return (
    <div className="mt-3 border-t pt-3 text-sm">
      <button
        type="button"
        className="font-medium text-teal-700 underline underline-offset-4 dark:text-teal-300 disabled:opacity-60"
        disabled={busy}
        onClick={() =>
          begin(async () => {
            setRows(null);
            try {
              if (site) {
                const result = await checkDeliveryAction(site);
                setRows(result.ok ? result.data : []);
              } else setRows(await runScrubsCheck());
            } catch {
              setRows([]);
            }
          })
        }
      >
        {busy ? "Checking event delivery…" : "Test event delivery"}
      </button>
      <span className="ml-2 text-xs text-muted-foreground">
        Test events are rolled back before they reach reports.
      </span>
      <div role="status">
        {rows &&
          (rows.length ? (
            <details className="mt-2">
              <summary className="cursor-pointer">
                {rows.filter((r) => r.ok).length} of {rows.length} checks passed
              </summary>
              <ul className="mt-1 grid gap-1 text-xs sm:grid-cols-2">
                {rows.map((r) => (
                  <li key={r.label}>
                    {r.label} · {r.ok ? "Passed" : "Failed"}
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            "Check unavailable. Try again after signing in."
          ))}
      </div>
    </div>
  );
}
