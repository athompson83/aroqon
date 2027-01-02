import Link from "next/link";
import { notesRows } from "@/lib/field-notes";
import type { Reading } from "@/lib/metricool";

export function FieldNotes({ rows }: { rows: Reading[] }) {
  return (
    <section id="field-notes" aria-labelledby="notes-title" className="scroll-mt-28 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="notes-title" className="text-xl font-semibold tracking-tight">
          Instagram Field Notes
        </h2>
        <Link
          className="text-sm font-semibold text-teal-700 underline dark:text-teal-300"
          href="/reports?source=field-notes"
        >
          DM verification log
        </Link>
      </div>
      <p className="text-sm text-muted-foreground">
        Lifetime totals for the nine 2027 posts. A dash means no verified reading yet. Each paid
        checkout counts once toward the total.
      </p>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
          <thead className="bg-muted/50">
            <tr>
              {[
                "Post",
                "Comments",
                "DMs sent",
                "Visits",
                "PDFs",
                "New accounts",
                "Checkouts",
                "Monthly",
                "90-day",
                "Total paid",
              ].map((h) => (
                <th key={h} scope="col" className="px-3 py-3 font-semibold first:text-left">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {notesRows(rows).map((r) => (
              <tr key={r.topic}>
                <th scope="row" className="px-3 py-3 text-left font-semibold">
                  <span className="mr-2 text-xs text-muted-foreground">{r.day}</span>
                  {r.topic.toUpperCase()}
                </th>
                {[
                  r.comments,
                  r.dms,
                  r.visits,
                  r.pdfs,
                  r.accounts,
                  r.checkouts,
                  r.monthly,
                  r.passes,
                  r.paid,
                ].map((n, i) => (
                  <td key={i} className="px-3 py-3 last:font-semibold">
                    {n?.toLocaleString("en-US") ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        The first tagged visit in a seven-day window gets credit for confirmed registrations and
        checkouts in that browser. Paid totals include verified Stripe sales even if the buyer never
        returns to the site. These are subsets of the NREMT funnel. Visits and PDF requests can
        repeat.
      </p>
    </section>
  );
}
