import Link from "next/link";
import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { readPartnerships } from "@/lib/hq";
import {
  partnershipStatus,
  partnershipStatusLabel,
  type partnershipInquiry,
} from "@/lib/partnerships";
import type { z } from "zod";
import { saveInquiry } from "./actions";

export const dynamic = "force-dynamic";

type Inquiry = z.infer<typeof partnershipInquiry>;
const pageSize = 25;
const displayDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/New_York",
  timeZoneName: undefined,
});

const feedback: Record<string, string> = {
  saved: "Inquiry updated.",
  invalid: "That change was invalid. Please try again.",
  stale: "This inquiry changed since you opened it. Review the current record before saving.",
  failed: "Could not save the inquiry. Please try again.",
};

export default async function PartnershipsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; update?: string }>;
}) {
  if (!(await isOwner())) redirect("/login");
  const q = await searchParams;
  const page =
    typeof q.page === "string" && /^\d{1,4}$/.test(q.page)
      ? Math.min(4001, Math.max(1, Number(q.page)))
      : 1;
  let records: Inquiry[];
  try {
    records = await readPartnerships((page - 1) * pageSize);
  } catch {
    records = [];
    return (
      <section className="mx-auto max-w-5xl space-y-3 px-4 py-8 sm:px-6">
        <h1 className="text-3xl font-semibold">Partnerships</h1>
        <p role="status" className="text-muted-foreground">
          The private inbox is unavailable. No inquiries are displayed.
        </p>
      </section>
    );
  }
  const message =
    typeof q.update === "string" && Object.hasOwn(feedback, q.update) ? feedback[q.update] : null;

  return (
    <section className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Owner only
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Partnerships</h1>
        <p className="text-sm text-muted-foreground">
          Review brands that reached out through your sites. Status and notes are private. Saving
          does not contact the sender.
        </p>
      </header>
      {message && (
        <p role="status" className="rounded-lg border bg-card p-3 text-sm">
          {message}
        </p>
      )}
      {records.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          No inquiries on this page.
        </p>
      ) : (
        <div className="space-y-4">
          {records.slice(0, pageSize).map((entry) => (
            <article key={entry.id} className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
              <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-semibold">{entry.company}</h2>
                  <p className="break-all text-sm text-muted-foreground">
                    {entry.name} · {entry.email}
                  </p>
                </div>
                <span className="rounded-full border px-2.5 py-1 text-xs font-medium">
                  {partnershipStatusLabel[entry.status]}
                </span>
              </header>
              <p className="text-xs text-muted-foreground">
                {entry.source} ·{" "}
                <time dateTime={entry.receivedAt}>
                  {displayDate.format(new Date(entry.receivedAt))} ET
                </time>
              </p>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">
                {entry.message}
              </p>
              <form
                action={saveInquiry}
                className="grid gap-3 border-t pt-4 sm:grid-cols-[10rem_1fr]"
              >
                <input type="hidden" name="id" value={entry.id} />
                <input type="hidden" name="updatedAt" value={entry.updatedAt} />
                <label className="space-y-1 text-xs font-medium">
                  <span>Status</span>
                  <select
                    name="status"
                    defaultValue={entry.status}
                    className="block w-full rounded-lg border bg-background p-2 text-sm"
                  >
                    {partnershipStatus.options.map((value) => (
                      <option key={value} value={value}>
                        {partnershipStatusLabel[value]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium">
                  <span>Private notes</span>
                  <textarea
                    name="notes"
                    rows={2}
                    maxLength={4000}
                    defaultValue={entry.notes}
                    className="block w-full rounded-lg border bg-background p-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  className="justify-self-start rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
                >
                  Save changes
                </button>
              </form>
            </article>
          ))}
        </div>
      )}
      <nav aria-label="Inquiry pages" className="flex items-center gap-5 text-sm">
        {page > 1 && (
          <Link className="underline" href={`/partnerships?page=${page - 1}`}>
            Previous
          </Link>
        )}
        {records.length > pageSize && page < 4001 && (
          <Link className="underline" href={`/partnerships?page=${page + 1}`}>
            Next
          </Link>
        )}
      </nav>
    </section>
  );
}
