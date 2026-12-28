import { Banner } from "@/components/hq/banner";
import { sites, kit } from "@/lib/partner-sites";
import { Download, ArrowUpRight, Inbox } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { InquiryTabs } from "./inquiry-tabs";
import { Outreach } from "./outreach";
import { ImportProspects } from "./outreach-controls";
import { readPartnerships, readOutreach } from "@/lib/hq";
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
  const [data, outreach] = await Promise.all([
    readPartnerships((page - 1) * pageSize).catch(() => null),
    readOutreach().catch(() => null),
  ]);
  const records: Inquiry[] = data ?? [];
  const message =
    typeof q.update === "string" && Object.hasOwn(feedback, q.update) ? feedback[q.update] : null;

  return (
    <section className="hq-page space-y-6 py-4 sm:py-6">
      <Banner>
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[.16em] text-teal-200">
            Owner inbox
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Partnerships</h1>
          <p className="mt-2 text-sm text-slate-300">
            Manage sponsor conversations, meeting briefs and follow-ups.
          </p>
        </div>
        <a
          href={kit}
          download
          className="flex items-center gap-2 rounded-xl bg-teal-200 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-teal-100"
        >
          <Download size={16} />
          Export press kit
        </a>
      </Banner>
      {outreach ? (
        <>
          <Outreach rows={outreach} />
          <ImportProspects />
        </>
      ) : (
        <p role="alert">
          Outreach is unavailable. Hold follow-ups until the tracker is back online.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 [overflow-wrap:anywhere] md:grid-cols-3">
        {sites.map((site) => (
          <a
            key={site.slug}
            className="rounded-xl border bg-card p-4 hover:border-teal-500"
            href={"/partner/" + site.slug}
            target="_blank"
            rel="noopener noreferrer"
          >
            <div className="flex items-center justify-between gap-2 font-semibold">
              {site.name}
              <ArrowUpRight size={17} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">Open public inquiry form</p>
          </a>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Website inquiries</h2>
        <span className="text-xs text-muted-foreground">Page {page} · Counts for this page</span>
      </div>
      <div className="grid grid-cols-2 gap-2 [overflow-wrap:anywhere] md:grid-cols-5">
        {partnershipStatus.options.map((status) => (
          <div className="rounded-xl border bg-card p-4" key={status}>
            <p className="text-xs text-muted-foreground">{partnershipStatusLabel[status]}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {records.slice(0, pageSize).filter((r) => r.status === status).length}
            </p>
          </div>
        ))}
      </div>
      {message && (
        <p role="status" className="rounded-lg border bg-card p-3 text-sm">
          {message}
        </p>
      )}
      {data === null ? (
        <p role="alert">The private website inbox is unavailable.</p>
      ) : records.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-5 py-12 text-center">
          <Inbox className="mx-auto mb-3 text-teal-600" size={30} />
          <p className="font-semibold">
            {page === 1 ? "No inquiries yet" : "No inquiries on this page"}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            New proposals will appear here with their source site and contact details.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 min-[100rem]:grid-cols-2">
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
                {sites.find((s) => s.slug === entry.source)?.name ?? entry.source} ·{" "}
                <time dateTime={entry.receivedAt}>
                  {displayDate.format(new Date(entry.receivedAt))} ET
                </time>
              </p>
              <InquiryTabs id={entry.id}>
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">
                  {entry.message}
                </p>
                <form
                  action={saveInquiry}
                  className="grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-[10rem_minmax(0,1fr)]"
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
                    <span>Private notes · Saving does not email the sender</span>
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
                    Save privately
                  </button>
                </form>
              </InquiryTabs>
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
