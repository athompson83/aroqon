import Link from "next/link";
import { CalendarClock, ArrowUpRight } from "lucide-react";
import { loadDashboard } from "@/lib/hq";
import { releases } from "@/lib/release-desk";
import { Desk } from "./desk";
export const dynamic = "force-dynamic";
export default async function ContentPage() {
  const { briefs } = await loadDashboard();
  const report = briefs
    .filter((b) => b.source === "dropbox-content")
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  const rows = report ? releases(report.body_md) : [];
  return (
    <div className="hq-page space-y-5 py-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-widest text-primary">
            OPERATIONS CENTER / PUBLISHING
          </p>
          <h1 className="my-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Content release desk
          </h1>
          <p className="text-sm text-muted-foreground">
            Find creator assets in Dropbox, review publishing status and prevent duplicate uploads.
          </p>
        </div>
        {report && (
          <Link
            className="flex items-center gap-2 rounded-xl border bg-card p-3 text-sm font-semibold hover:text-primary"
            href={"/reports?source=dropbox-content&id=" + report.id}
          >
            Full evidence report <ArrowUpRight size={14} />
          </Link>
        )}
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-xs text-muted-foreground">
        <div className="flex gap-3">
          <CalendarClock size={20} className="text-good" />
          <div>
            <strong className="mb-1 block text-sm text-foreground">
              Latest inventory snapshot
            </strong>
            {report
              ? new Date(report.created_at).toLocaleString("en-US", {
                  timeZone: "America/New_York",
                  dateStyle: "medium",
                  timeStyle: "short",
                }) + " ET"
              : "No snapshot available"}
          </div>
        </div>
        <p className="max-w-xl">
          An unverified asset may already be online. Check the exact edition before uploading.
          Scheduled entries reflect owner reports. Published episodes can have unverified file
          revisions.
        </p>
      </div>
      {rows.length ? (
        <Desk rows={rows} />
      ) : (
        <p>No inventory rows available. Check the evidence report for coverage.</p>
      )}
    </div>
  );
}
