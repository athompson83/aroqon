import { sources, medSource } from "@/lib/practice";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { loadDashboard, affiliateData, affiliateActivity, practiceReport } from "@/lib/hq";
import { channels } from "@/lib/affiliates";
import { windows, display, labels, ytSource, channel, type Field } from "@/lib/youtube";
import { Markdown } from "@/components/hq/markdown";
import { YouTubeEntry } from "@/components/hq/youtube-entry";
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await isOwner())) redirect("/login");
  const [hq, aff, practiceData, activity] = await Promise.all([
    loadDashboard().catch(() => null),
    affiliateData().catch(() => null),
    practiceReport().catch(() => null),
    affiliateActivity().catch(() => null),
  ]);
  if (!hq)
    return (
      <p className="p-8">HQ could not load reporting data. Reload before entering a review.</p>
    );
  const history = windows(hq.metrics);
  const [last, prev] = history;
  const reviews = hq.briefs.filter((b) => b.source === ytSource);
  const month = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone: "America/New_York",
  }).format(new Date());
  const revenueFields: Field[] = ["watch", "education", "shorts"];
  const core: Field[] = ["revenue", "views", "hours", "net"];
  const conversion: Field[] = ["visits", "registrations", "sales", "siteUsd"];
  const comparison: Field[] = [...core, "ctr", "stayed", "regular"];
  const colors = ["bg-teal-500", "bg-blue-500", "bg-amber-500"];
  return (
    <div className="hq-page grid grid-cols-1 gap-5 py-6 min-[112rem]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <header className="col-span-full flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            YouTube · The Resuscitationist
          </p>
          <h1 className="my-2 text-3xl font-semibold tracking-tight">Channel performance</h1>
          <p className="text-sm text-muted-foreground">
            {last ? "28 days through " + last.end : "Record a Studio snapshot to start tracking."} ·
            Weekly review · USD
          </p>
        </div>
        <a
          href={channel}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border bg-card px-4 py-2 text-sm"
        >
          Open Studio ↗
        </a>
      </header>
      {last && (
        <>
          <div className="col-span-full grid grid-cols-2 gap-3 lg:grid-cols-4">
            {core.map((k) => (
              <div
                key={k}
                className="min-w-0 rounded-xl border bg-card p-3 [overflow-wrap:anywhere] sm:p-4"
              >
                <div className="text-sm text-muted-foreground">{labels[k]}</div>
                <p className="my-2 text-xl font-semibold tabular-nums sm:text-2xl">
                  {display(k, last[k])}
                </p>
                <span className="text-xs text-muted-foreground">
                  {prev ? "Previous · " + display(k, prev[k]) : "First snapshot"}
                </span>
              </div>
            ))}
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
            <section className="rounded-xl border bg-card p-5">
              <h2 className="mb-4 font-semibold">YouTube revenue mix</h2>
              {revenueFields.map((k, i) => (
                <div key={k} className="mb-4 text-sm">
                  <div className="mb-1 flex flex-wrap justify-between gap-2">
                    <span>{labels[k]}</span>
                    <strong>{display(k, last[k])}</strong>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={"h-full " + colors[i]}
                      style={{
                        width:
                          Math.max(
                            0,
                            Math.min(100, last.revenue ? (100 * (last[k] ?? 0)) / last.revenue : 0),
                          ) + "%",
                      }}
                    />
                  </div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Estimated amounts from Studio. Components may exclude other income or adjustments.
              </p>
            </section>
            <section className="rounded-xl border bg-card p-5">
              <h2 className="mb-4 font-semibold">Website conversions from YouTube</h2>
              {conversion.map((k) => (
                <div key={k} className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm">
                  <span>{labels[k]}</span>
                  <strong>{display(k, last[k])}</strong>
                </div>
              ))}
              <p className="mt-3 text-xs text-muted-foreground">
                A dash means unverified. Website sales and commissions are tracked separately from
                YouTube earnings.
              </p>
            </section>
          </div>
          <section className="min-w-0 overflow-x-auto rounded-xl border bg-card p-5">
            <h2 className="mb-1 font-semibold">Rolling 28-day results</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Overlapping periods · Last 90 days of snapshots
            </p>
            <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
              <thead>
                <tr>
                  <th className="pr-4">Through</th>
                  {comparison.map((k) => (
                    <th
                      className="px-3 text-right text-xs font-medium text-muted-foreground"
                      key={k}
                    >
                      {labels[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((w) => (
                  <tr className="border-t" key={w.end}>
                    <td className="py-3">{w.end}</td>
                    {comparison.map((k) => (
                      <td key={k} className="px-3 text-right">
                        {display(k, w[k])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
      <section className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold">YouTube affiliate placements · {month}</h2>
          <Link className="text-sm text-primary underline" href="/affiliates">
            Affiliate ledger
          </Link>
        </div>
        {["resusstudyyt-20", "resusecgvideo-20"].map((tag) => {
          const r = aff?.payload?.reports.find((row) => row.tag === tag && row.month === month);
          const events = activity?.filter((v) => v.tag === tag && v.month === month);
          return (
            <div
              className="mt-4 grid gap-2 border-t pt-3 text-sm sm:grid-cols-[2fr_1fr_1fr_1fr] sm:gap-4"
              key={tag}
            >
              <strong>{channels[tag]}</strong>
              <span>
                Site clicks {events?.length ? events.reduce((sum, x) => sum + x.clicks, 0) : "—"}
              </span>
              <span>Amazon orders {r?.ordered ?? "—"}</span>
              <span>Commission {r ? display("revenue", r.cents / 100) : "—"}</span>
            </div>
          );
        })}
        {(!aff || !activity) && <p>Some affiliate data is unavailable.</p>}
      </section>
      <section className="min-w-0 space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Practice traffic · 28 days</h2>
        <p className="text-sm text-muted-foreground">
          Today and 27 preceding days, Eastern time. The comparison covers the previous 28 days.
          Tracking begins with the December 2026 rollout. Dashes indicate no recorded data or an
          inapplicable step.
        </p>
        {practiceData === null ? (
          <p>Practice report unavailable. Reload to retry.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm tabular-nums">
              <thead>
                <tr>
                  {[
                    "Placement",
                    "Arrivals",
                    "First answers",
                    "ECG Lab clicks",
                    "PDF clicks",
                    "Prior arrivals",
                  ].map((n, i) => (
                    <th className={i ? "p-2 whitespace-nowrap" : "text-left"} key={n}>
                      {n}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(sources).map(([key, label]) => {
                  const get = (kind: string) =>
                    practiceData.find((a) => a.source === key && a.kind === kind);
                  const visits = get("arrival");
                  return (
                    <tr className="border-t" key={key}>
                      <th className="text-left py-2 font-medium">{label}</th>
                      <td className="px-2">{visits?.recent ?? "—"}</td>
                      {["answer", "lab", "download"].map((kind) => (
                        <td key={kind} className="px-2">
                          {medSource(key) === (kind === "download")
                            ? (get(kind)?.recent ?? (visits?.recent ? 0 : "—"))
                            : "—"}
                        </td>
                      ))}
                      <td className="px-2">{visits?.previous ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          One count per action and source in a 30-minute tab session where storage is available. The
          ECG page counts the first submitted answer and onward lab clicks. The pharmacology lecture
          counts worksheet clicks. Shared links retain the source label. Counts can include
          automation or miss private visits.
        </p>
      </section>
      <YouTubeEntry />
      {reviews.map((r) => (
        <details
          className="col-span-full min-w-0 rounded-xl border bg-card p-5 [overflow-wrap:anywhere]"
          key={r.id}
        >
          <summary className="cursor-pointer text-sm font-semibold">{r.headline}</summary>
          <Markdown source={r.body_md} />
        </details>
      ))}
    </div>
  );
}
