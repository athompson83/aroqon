import type { Activity } from "@/lib/infrastructure";
import { studyResults } from "@/lib/study-links";
const num = (n: number) => n.toLocaleString("en-US");
export function StudyLinks({
  events,
  days,
  today,
}: {
  events: Activity;
  days: number;
  today: string;
}) {
  const { home, links } = studyResults(events);
  return (
    <section className="scroll-mt-28 space-y-3" id="study-links" aria-labelledby="study-title">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="study-title" className="text-xl font-semibold tracking-tight">
          Rhythm quiz &amp; referrals
        </h2>
        <span className="text-xs text-muted-foreground">
          {days === 1 ? "Today" : days + " days including today"} · {today} ET · Tracking since Dec
          28
        </span>
      </header>
      <div className="grid gap-3 xl:grid-cols-2">
        <article className="hq-panel min-w-0 rounded-xl border bg-card p-4 sm:p-5">
          <h3 className="font-semibold">Mastering Cardiology homepage</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            How often does a homepage load lead to a quiz click?
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {home.map(({ channel, loads, clicks, rate }) => (
              <div key={channel} className="min-w-0 rounded-lg bg-muted/50 p-2.5 sm:p-3">
                <p className="text-xs font-semibold">
                  {channel === "direct" ? "Direct" : channel === "owned" ? "Our sites" : "Other"}
                </p>
                <p className="my-1 text-xl font-semibold tabular-nums text-primary sm:text-2xl">
                  {rate === null ? "—" : rate.toFixed(1) + "%"}
                </p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {clicks > loads
                    ? "Check tracking"
                    : !loads
                      ? "Awaiting traffic"
                      : num(clicks) + " clicks / " + num(loads) + " loads"}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Review after 500 direct homepage loads. The earlier sitewide rate covered all study
            links and pages. Use this narrower measure for the quiz.
          </p>
        </article>
        <article className="hq-panel min-w-0 rounded-xl border bg-card p-4 sm:p-5">
          <h3 className="font-semibold">Cross-promotions</h3>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 text-right text-xs tabular-nums sm:gap-x-6">
            <div className="pb-1 text-left text-muted-foreground">From → destination</div>
            <div className="text-muted-foreground">Clicks</div>
            <div className="text-muted-foreground">Arrivals</div>
            {links.map((row) => (
              <div key={row.from} className="contents">
                <div className="border-t py-2 text-left font-medium">
                  {row.from}
                  <span className="block text-muted-foreground">→ {row.to}</span>
                </div>
                <div className="border-t py-2 text-sm">
                  {row.clicks === null ? "—" : num(row.clicks)}
                </div>
                <div className="border-t py-2 text-sm font-semibold">{num(row.arrivals)}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Arrivals count tagged page loads, including repeat visits. The Resuscitationist reports
            arrivals only. Zero means no event recorded. No person-level matching or completion
            tracking.
          </p>
        </article>
      </div>
    </section>
  );
}
