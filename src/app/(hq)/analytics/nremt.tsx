import { nremtReport, freeReport } from "@/lib/hq";
import { windowCounts, freeCounts, stripeHistory } from "@/lib/nremt-funnel";

export async function Nremt({ end, days }: { end: string; days: number }) {
  const [rows, workspace] = await Promise.all([
    nremtReport().catch(() => null),
    freeReport().catch(() => null),
  ]);
  const panel = "scroll-mt-28 rounded-xl border bg-card p-5 shadow-sm";
  const note = "text-sm text-muted-foreground";
  if (!rows)
    return (
      <section id="nremt" className={panel}>
        <h2>MasterTheNREMT funnel</h2>
        <p role="status">Data unavailable. No conversion rates calculated.</p>
      </section>
    );
  const stats = windowCounts(rows, end, days);
  const reconciled = stripeHistory(rows, end);
  const activity = reconciled.filter((r) => r.checkout > 0);
  const latestSale = activity.find((r) => r.monthly + r.passes > 0);
  const free = workspace ? freeCounts(workspace, stats.start, end) : null;
  const prior = windowCounts(
    rows,
    new Date(Date.parse(stats.start) - 86400000).toISOString().slice(0, 10),
    days,
  );
  const baseline = windowCounts(rows, "2026-12-29", 7);
  const first = windowCounts(rows, "2027-01-06", 7);
  const { total, visits, started, completed } = stats;
  const live = end >= "2026-12-30" && visits > 0;
  const fmt = (v: number | null) => (v === null ? "—" : v.toLocaleString("en-US"));
  const sample = (stage: "account" | "checkout" | "monthly" | "pass") => total(stage, "sample")!;
  const comparison = prior.start >= "2026-12-31" && prior.visits > 0 && days > 0;
  const items = [
    ["Landing visits", visits, "Homepage tabs", prior.visits],
    ["First answer", started, stats.startRate + " of visits", prior.started],
    ["Finished practice", completed, stats.finishRate + " of starts", prior.completed],
    [
      "New accounts",
      sample("account"),
      stats.accountRate + " of finishes",
      prior.total("account", "sample"),
    ],
    ["Checkouts", sample("checkout"), "After practice", prior.total("checkout", "sample")],
    ["Monthly returns", sample("monthly"), "Paid after practice", prior.total("monthly", "sample")],
    ["Pass returns", sample("pass"), "Paid after practice", prior.total("pass", "sample")],
  ] as const;
  const insufficient = visits < 100 || started < 20;
  return (
    <section id="nremt" className={panel + " space-y-5"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">MasterTheNREMT conversion funnel</h2>
          <p className={note}>
            {stats.start} – {end} · Eastern time · {days === 1 ? "1 day" : days + " days"}
          </p>
        </div>
        <nav
          aria-label="NREMT reporting period"
          className="flex flex-wrap gap-4 text-sm font-medium text-teal-700 dark:text-teal-300"
        >
          {[
            ["Today", "1&live=1"],
            ["7 days", "7&live=0"],
            ["28 days", "28&live=0"],
          ].map(([text, key]) => (
            <a
              key={text}
              className="py-2 underline underline-offset-4"
              href={"/analytics?site=master-the-nremt&days=" + key + "#nremt"}
            >
              {text}
            </a>
          ))}
        </nav>
      </div>
      {stats.start <= "2026-12-30" && (
        <p className={note}>
          Tracking began December 30, 2026. This window includes time before launch.
        </p>
      )}
      {!live && (
        <p role="status" className={note}>
          No measured landing visits in this window. Rates are unavailable.
        </p>
      )}
      <ol className="grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-7">
        {items.map(([label, value, detail, previous], index) => (
          <li key={label} className="min-w-0 rounded-lg border p-3">
            <div className="text-sm font-medium">{label}</div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              {live ? fmt(value) : "—"}
            </div>
            {index < 3 && live && (
              <div className="my-2 h-1.5 overflow-hidden rounded bg-muted">
                <div
                  className="h-full bg-teal-600 dark:bg-teal-400"
                  style={{ width: Math.min(100, (100 * value) / visits) + "%" }}
                />
              </div>
            )}
            <div className={note}>{live ? detail : "Awaiting data"}</div>
            {comparison && <div className={note}>Prior {fmt(previous)}</div>}
          </li>
        ))}
      </ol>
      <p className={note}>
        One visit per tab per Eastern day. Practice starts with an answer. The final four cards
        count events after completing a sample in that tab. Buyers can use existing accounts or skip
        practice. Email confirmations in another tab may lose attribution.
      </p>
      <section className="space-y-3 rounded-lg border p-4" aria-labelledby="free-title">
        <h3 id="free-title" className="font-semibold">
          Free workspace to paid study
        </h3>
        {!free ? (
          <p className={note}>Workspace data unavailable.</p>
        ) : !free.visits &&
          !free.sources.some((s) => s.compare || s.review || s.checkout || s.monthly || s.pass) ? (
          <p className={note}>
            Awaiting free workspace activity in this period. Tracking began December 30, 2026.
          </p>
        ) : (
          <>
            <p className="text-sm">
              <strong>{fmt(free.visits)}</strong> free workspace tabs ·{" "}
              <strong>{fmt(free.finished)}</strong> finished guided study
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm tabular-nums">
                <caption className="sr-only">
                  Plan engagement and verified outcomes by free workspace entry point
                </caption>
                <thead>
                  <tr>
                    {[
                      "Entry point",
                      "Compare",
                      "Review",
                      "Checkout",
                      "Monthly paid",
                      "Pass paid",
                    ].map((label) => (
                      <th
                        className="whitespace-nowrap px-2 py-2 first:text-left"
                        scope="col"
                        key={label}
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {free.sources.map((s) => (
                    <tr className="border-t" key={s.label}>
                      <th className="text-left font-medium whitespace-nowrap p-2" scope="row">
                        {s.label}
                      </th>
                      {[s.compare, s.review, s.checkout, s.monthly, s.pass].map((n, i) => (
                        <td className="p-2" key={i}>
                          {fmt(n)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={note}>
              Individual study only. Workspace and completion counts use one tab per Eastern day.
              Compare and review count once per entry point per tab per day. A learner can use
              multiple entry points.
            </p>
            <p className={note}>
              Paid columns count verified returns matched to the original checkout, on the return
              date. They exclude purchases without a return. These outcomes are included in the
              funnel above. Never add them to Stripe totals.
            </p>
            {stats.start <= "2026-12-30" && (
              <p className={note}>
                Includes launch time or earlier. Use December 31 through January 6 as the first full
                week.
              </p>
            )}
          </>
        )}
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="font-semibold">All paths</h3>
          <dl className="mt-2 text-sm">
            {(
              [
                ["Signup clicks from landing", total("signup")],
                ["Plan clicks from landing", total("pricing")],
                ["Email confirmation requests", total("requested")],
                ["New verified accounts seen at sign-in", total("account")],
                ["Checkout sessions opened", total("checkout")],
                ["Paid monthly returns", total("monthly")],
                ["Paid pass returns", total("pass")],
              ] as const
            ).map(([label, n]) => (
              <div key={label} className="flex justify-between gap-3 border-b py-1.5">
                <dt>{label}</dt>
                <dd className="font-semibold tabular-nums">
                  {end < "2026-12-30" || (!live && !n) ? "—" : fmt(n)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="space-y-3">
          <h3 className="font-semibold">Stripe reconciliation</h3>
          {stats.reconciledDays === days ? (
            <>
              <p className="text-sm">
                Checkouts {fmt(stats.checkout)} · Paid subscriptions {fmt(stats.monthly)} · Paid
                passes {fmt(stats.passes)}
              </p>
              <p className="font-medium">Checkout to paid {stats.paidRate}</p>
            </>
          ) : (
            <p className="text-sm">
              Awaiting Stripe reconciliation · {stats.reconciledDays} of {days} days verified in
              this period.
            </p>
          )}
          <p className={note}>
            Gross initial purchases by checkout date, including buyers who did not return to the
            site. Excludes renewals, free orders and tests. Paid returns above can overlap these
            sales.
          </p>
          {latestSale && latestSale.day < stats.start && (
            <p className="text-sm font-medium">
              Latest verified sale before this period · {latestSale.day} ET
            </p>
          )}
          {reconciled.length > 0 && (
            <details className="rounded-lg border p-3 text-sm">
              <summary className="cursor-pointer font-medium">
                Checkout history · Latest verified day {reconciled[0].day}
              </summary>
              <p className="my-2 text-xs text-muted-foreground">
                Across reporting periods through {end}. Only verified dates with checkout activity
                appear below.
              </p>
              {activity.length ? (
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-right text-xs tabular-nums">
                    <caption className="sr-only">
                      Verified Stripe checkouts and gross purchases
                    </caption>
                    <thead>
                      <tr>
                        <th className="text-left">Date ET</th>
                        <th>Checkouts</th>
                        <th>Monthly</th>
                        <th>Passes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activity.map((r) => (
                        <tr key={r.day} className="border-t">
                          <th scope="row" className="text-left py-2 font-normal whitespace-nowrap">
                            {r.day}
                          </th>
                          <td>{fmt(r.checkout)}</td>
                          <td>{fmt(r.monthly)}</td>
                          <td>{fmt(r.passes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>No checkouts on verified dates.</p>
              )}
            </details>
          )}
          <h3 className="font-semibold">Optimization focus</h3>
          <p className={note}>
            {!live
              ? "Wait for measured visits."
              : insufficient
                ? "Collect more observations before comparing changes. Check the first answer and signup paths for errors."
                : started / visits < 0.25
                  ? "Check the first question and mobile entry point."
                  : completed / started < 0.5
                    ? "Review question length and the visibility of Next question."
                    : !sample("account")
                      ? "Test the signup handoff after the score."
                      : "Compare plan interest, checkout starts and settled sales before changing the offer."}
          </p>
        </div>
      </div>
      <details className="border-t pt-3 text-sm">
        <summary className="cursor-pointer font-medium">Baseline and measurement notes</summary>
        <div className="mt-3 space-y-2">
          <p>
            Dec 23–29, 2026 · 46 homepage views, 97 sitewide page views and 92 estimated browsers
            across the site. Practice and verified accounts were not measured. Stripe recorded{" "}
            {fmt(baseline.monthly)} new paid subscriptions and {fmt(baseline.passes)} paid passes
            for fully reconciled dates.
          </p>
          <p>
            {end < "2027-01-07"
              ? "The first seven full measurement days run Dec 31–Jan 6."
              : `Dec 31–Jan 6 · ${first.visits} landing visits · ${first.startRate} answered · ${first.finishRate} finished among starters · ${first.accountRate} signed up among finishers.`}
          </p>
          <p>
            Counts are anonymous observations, not unique people. A verified account requires a
            confirmed user created within seven days of sign-in. Requests alone do not count. Paid
            returns require Stripe verification and a positive total. Privacy opt-outs and
            cross-device visits limit attribution. Compare complete windows only.
          </p>
        </div>
      </details>
    </section>
  );
}
