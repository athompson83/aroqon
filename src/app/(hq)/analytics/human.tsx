import { trackingStatus } from "@/lib/hq";
import { ScrubsCheck } from "./scrubs-check";
import { Stethoscope } from "lucide-react";
import Link from "next/link";
import { Asterisk, CalendarDays, Globe, HeartPulse, CircleCheck, Circle } from "lucide-react";
import type { z } from "zod";
import { properties, summarize } from "@/lib/human";
import type { reach } from "@/lib/reach";
import { trafficDetail } from "@/lib/traffic-detail";
import { TrafficExplorer } from "./traffic-explorer";

const fmt = (n: number) => n.toLocaleString("en-US");
const siteIcons = [Globe, HeartPulse, Asterisk, Stethoscope];

export async function Human({
  data,
  days,
  site,
  live,
}: {
  data: z.infer<typeof reach>;
  days: number;
  site: string;
  live: boolean;
}) {
  const latest = site === "scrubs-and-shears" ? null : await trackingStatus(site).catch(() => null);
  const detail = trafficDetail(data.reports, site, data.today, days, live);
  const { end, start, span, totals: m } = detail;
  const link = (s: string, n: number) =>
    "/analytics?site=" + s + "&days=" + (n || days) + (n ? "" : "&live=1");
  const ref = data.reports.filter((r) => r.source === "Web visitors · " + site && r.day === end);
  const platform = (k: string) =>
    ref.find((r) => r.label === k + " · prior " + (days === 1 ? "day" : "7 days"))?.value;
  return (
    <section className="space-y-4 scroll-mt-28" id="human">
      <nav aria-label="Website" className="grid gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4">
        {Object.entries(properties).map(([slug, name], i) => {
          const active = slug === site;
          const q = active ? m : summarize(data.reports, slug, end, span);
          const Icon = siteIcons[i] ?? Globe;
          const State = active ? CircleCheck : Circle;
          return (
            <Link
              key={slug}
              aria-current={active ? "page" : undefined}
              href={link(slug, live ? 0 : days)}
              className={
                "flex items-center gap-3 rounded-xl border px-3 py-2 transition-colors sm:p-4 2xl:gap-4 2xl:px-5 " +
                (active
                  ? "border-teal-600 bg-teal-500/[0.07] ring-1 ring-inset ring-teal-600 dark:border-teal-400 dark:ring-teal-400"
                  : "bg-card hover:border-teal-600/70 hover:bg-muted")
              }
            >
              <Icon
                aria-hidden
                className={
                  "size-6 shrink-0 2xl:size-9 " +
                  (active ? "text-teal-700 dark:text-teal-300" : "text-muted-foreground")
                }
                strokeWidth={1.6}
              />
              <div>
                <div className="font-semibold tracking-tight 2xl:text-lg">{name}</div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground tabular-nums xl:text-sm">
                  {q.observed ? (
                    <>
                      <span>
                        Unique{" "}
                        <b className="text-foreground">{q.visitors ? fmt(q.visitors) : "—"}</b>
                      </span>
                      <span className="border-l pl-2">
                        Views <b className="text-foreground">{fmt(q.views)}</b>
                      </span>
                      {span > 1 && q.observed < span && (
                        <span>
                          · {q.observed}/{span} days
                        </span>
                      )}
                    </>
                  ) : (
                    "Awaiting traffic"
                  )}
                </div>
              </div>
              <State
                aria-hidden
                className={
                  "ml-auto size-4 shrink-0 " +
                  (active ? "text-teal-700 dark:text-teal-300" : "text-muted-foreground/60")
                }
              />
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">Human Traffic</h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays aria-hidden size={16} />
            {span > 1 ? start + " – " : ""}
            {end} ET {live ? "· In progress" : ""}
            {span > 1 && (
              <span className={m.observed < span ? "text-amber-800 dark:text-amber-300" : ""}>
                · {m.observed}/{span} days with views
              </span>
            )}
          </p>
        </div>
        <nav
          aria-label="Human traffic period"
          className="flex max-w-full flex-wrap gap-0.5 rounded-lg border bg-card p-1"
        >
          {[0, 1, 7, 28].map((n) => {
            const active = live ? n === 0 : n === days;
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={
                  "rounded-md px-2 py-2 text-xs font-medium sm:px-4 sm:text-sm " +
                  (active
                    ? "bg-teal-700 text-white dark:bg-teal-300 dark:text-slate-950"
                    : "hover:bg-muted")
                }
                key={n}
                href={link(site, n)}
              >
                {n === 0 ? "Today" : n === 1 ? "Yesterday" : n + " days"}
              </Link>
            );
          })}
        </nav>
      </div>
      {site === "scrubs-and-shears" && (
        <section aria-label="Learning activity" className="rounded-xl border bg-card p-4">
          <h3 className="font-semibold">Learning activity</h3>
          <dl className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-5">
            {[
              ["Quiz starts", m.actions.quiz_start],
              ["Full quizzes completed", m.actions.quiz_complete],
              ["PDF clicks", m.actions.download],
              ["Companion link clicks", m.actions.referral_click],
              ["Amazon clicks", m.books],
            ].map(([label, count]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums">
                  {m.observed || count ? fmt(Number(count)) : "—"}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            Counts reflect the selected period. PDF and book clicks measure interest. Completed
            downloads and purchases are unconfirmed.
          </p>
          <ScrubsCheck />
        </section>
      )}
      {site !== "scrubs-and-shears" && (
        <section className="rounded-xl border bg-card p-4 text-sm">
          <h3 className="font-semibold">Event delivery</h3>
          <p className="text-xs text-muted-foreground">
            Automatic checks run Mondays at 12:00 UTC. No orders or signups are created.
          </p>
          {latest && (
            <div className="mt-2">
              Last run ·{" "}
              {new Date(latest.checked_at).toLocaleString("en-US", {
                timeZone: "America/New_York",
                dateStyle: "medium",
                timeStyle: "short",
              })}{" "}
              ET · {latest.total - latest.failures.length} of {latest.total} passed
              {Date.now() - Date.parse(latest.checked_at) > 8 * 86400000 && (
                <strong> · Overdue</strong>
              )}
              {latest.failures.length > 0 && (
                <p className="text-destructive">{latest.failures.join(", ")}</p>
              )}
            </div>
          )}
          <ScrubsCheck key={site} site={site} />
        </section>
      )}
      <TrafficExplorer key={site + start + end} detail={detail} site={site} />
      <details className="text-sm text-muted-foreground">
        <summary className="w-fit cursor-pointer hover:text-foreground">
          How visitors and conversions are counted
        </summary>
        <p className="mt-2 max-w-5xl leading-relaxed">
          HQ estimates unique browsers per site. A browser first seen during the period counts as
          new. A previous visit before the period counts as returning. A page visible for 15
          consecutive seconds qualifies as engaged. Known bots and privacy opt-outs are filtered.
          Blocked storage left {m.observed ? fmt(m.unknown) : "—"} views without visitor estimates
          in this period. Devices and cleared storage can affect counts. The chart counts each day
          independently. Period totals count each browser once. Comparisons require two complete
          periods with coverage. The 32-day history cannot cover two 28-day windows.
        </p>
        {!live && days !== 28 && platform("Unique visitors") != null && (
          <p className="mt-2">
            Vercel comparison · {fmt(platform("Unique visitors")!)} visitors ·{" "}
            {platform("Pageviews") != null ? fmt(platform("Pageviews")!) : "—"} views. Its daily
            identifiers can count repeat readers across days.
          </p>
        )}
      </details>
    </section>
  );
}
