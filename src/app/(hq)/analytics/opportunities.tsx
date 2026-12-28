import Link from "next/link";
import { minimumLoads, siteOpportunities } from "@/lib/site-opportunities";
import type { Activity } from "@/lib/infrastructure";
import { properties } from "@/lib/human";

const labels = {
  review: "Test an improvement",
  monitor: "Track the next period",
  collect: "Gather more data",
  missing: "No load data",
  verify: "Check tracking",
};
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

export function Opportunities({
  events,
  days,
  today,
}: {
  events: Activity;
  days: number;
  today: string;
}) {
  const rows = siteOpportunities(events);
  return (
    <section
      id="opportunities"
      aria-labelledby="opportunities-heading"
      className="scroll-mt-24 space-y-3"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="opportunities-heading" className="text-xl font-semibold tracking-tight">
          Where visitors take action
        </h2>
        <span className="text-xs text-muted-foreground">
          {days === 1 ? "Today" : days + " days including today"} · {today} ET in progress
        </span>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map(({ site, label, primary, reference, state, action, trial }) => (
          <article
            key={site}
            className="hq-panel flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4"
          >
            <h3 className="text-sm font-semibold">{label}</h3>
            <p
              className={
                "text-xs font-semibold " +
                (state === "review"
                  ? "text-primary"
                  : state === "monitor" || state === "collect"
                    ? "text-muted-foreground"
                    : "text-warn")
              }
            >
              {labels[state]}
            </p>
            <p className="text-sm text-muted-foreground">
              <strong className="mr-1 text-2xl font-semibold tabular-nums text-foreground">
                {primary?.per100 == null ? "—" : fmt(primary.per100)}
              </strong>
              {action.toLowerCase()}s per 100 loads
            </p>
            {primary && (
              <p className="text-xs text-muted-foreground">
                <span className="capitalize">{primary.channel}</span> · {fmt(primary.loads)} loads ·{" "}
                {primary.clicks === null
                  ? "No clicks reported"
                  : fmt(primary.clicks) + " recorded clicks"}
              </p>
            )}
            <p className="flex-1 text-sm leading-relaxed">
              {reference && (
                <>
                  The {reference.channel} source recorded {fmt(reference.per100!)} per 100 on{" "}
                  {fmt(reference.loads)} loads.{" "}
                </>
              )}
              {state === "missing"
                ? "Check public page measurement before assessing demand."
                : state === "verify"
                  ? "Verify the link and its event before interpreting missing clicks."
                  : state === "collect"
                    ? "Check again at " +
                      minimumLoads +
                      " loads from this source within one period."
                    : state === "review"
                      ? trial
                      : "Compare the next period on the same source and check the final outcome separately."}
            </p>
            {Object.hasOwn(properties, site) ? (
              <Link
                className="w-fit text-sm font-medium text-primary hover:underline"
                href={"/analytics?site=" + site + "&days=" + days + "&live=1#human"}
              >
                Inspect traffic →
              </Link>
            ) : (
              <a
                className="w-fit text-sm font-medium text-primary hover:underline"
                href="#site-activity"
              >
                View activity →
              </a>
            )}
          </article>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Each card shows the busiest source by recorded page loads. Source comparisons require at
        least {minimumLoads} loads each on the same site. Audience mix can differ. Clicks can repeat
        and do not establish purchases or confirmed signups.
      </p>
    </section>
  );
}
