import { GeographyPanel } from "./geography-panel";
import { properties } from "@/lib/human";
import { Human } from "./human";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { readReach } from "@/lib/hq";
import { upload } from "./actions";

export const dynamic = "force-dynamic";
const fmt = (n: number) => n.toLocaleString("en-US");
const panel = "rounded-xl border bg-card p-5 shadow-sm";
const note = "text-sm text-muted-foreground";
const row = "border-b last:border-b-0 hover:bg-muted/40";
const table =
  "w-full text-sm tabular-nums text-right whitespace-nowrap [&_td]:p-2 [&_th]:p-2 [&_th]:font-medium [&_th]:text-muted-foreground";
export default async function Analytics({
  searchParams,
}: {
  searchParams: Promise<{
    days?: string;
    site?: string;
    live?: string;
    import?: string;
  }>;
}) {
  if (!(await isOwner())) redirect("/login");
  const q = await searchParams;
  const geographySite =
    q.site && Object.hasOwn(properties, q.site)
      ? q.site
      : "the-resuscitationist";
  const days = q.days === "28" ? 28 : q.days === "1" ? 1 : 7;
  const data = await readReach(days).catch(() => null);
  if (!data)
    return (
      <p className="p-8">
        Analytics unavailable. Check the database connection.
      </p>
    );
  const { web, trend, today } = data;
  const reports = data.reports.filter(
    (r) =>
      r.source !== "Event exclusions" &&
      !r.source.startsWith("Audience · ") &&
      !r.source.startsWith("Outcomes · "),
  );
  // Keep the underlying counts intact. Each verified correction is keyed by day and bucket.
  const exclusions = data.reports.filter((r) => {
    const age = (Date.parse(today) - Date.parse(r.day)) / 86400000;
    return (
      r.source === "Event exclusions" && age >= 0 && age < days && r.value > 0
    );
  });
  const events = data.events
    .map((e) => {
      const key = [e.site, e.channel, e.kind].join("/");
      const n = exclusions
        .filter((r) => r.label === r.day + "/" + key)
        .reduce((total, r) => total + r.value, 0);
      return { ...e, hits: Math.max(0, e.hits - n) };
    })
    .filter((e) => e.hits > 0);
  const instrumented = [
    "the-resuscitationist",
    "masteringcardiology",
    "master-the-nremt",
    "captivate",
    "rise",
  ];
  const sum = (key: "requests" | "home" | "google" | "openai") =>
    web.reduce((n, r) => n + r[key], 0);
  const max = Math.max(1, ...trend.map((r) => r.requests));
  const sources = [...new Set(reports.map((r) => r.source))].sort(
    (a, b) => Number(a.startsWith("Google")) - Number(b.startsWith("Google")),
  );
  const groups = [...new Set(events.map((r) => r.site + " / " + r.channel))];
  const kinds = [
    "view",
    "engaged",
    "amazon",
    "lulu",
    "pricing",
    "study",
    "download",
    "signup",
  ];
  const descriptions: Record<string, string> = {
    view: "Page loads",
    engaged: "15s visible",
    amazon: "Amazon clicks",
    lulu: "Lulu clicks",
    pricing: "Pricing clicks",
    study: "Study clicks",
    download: "File clicks",
    signup: "Signup clicks",
  };
  const latest = trend.at(-1)?.day;
  return (
    <div className="mx-auto max-w-[1700px] space-y-6 px-4 py-7 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-teal-600">
            Aroqon • Growth
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Audience &amp; sales
          </h1>
        </div>
      </header>
      <Human
        data={data}
        days={days}
        site={q.site}
        live={q.live !== "0" && (q.live === "1" || !q.days)}
      />
      {process.env.HQ_GEOGRAPHY_ENABLED === "1" && (
        <GeographyPanel site={geographySite} />
      )}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-xl font-semibold">
            Infrastructure &amp; crawler traffic
          </h2>
          <p className={note}>
            Production through {latest ?? "—"} · {trend.length} of {days}{" "}
            complete days · Eastern time
          </p>
        </div>
        <nav className="flex gap-1 rounded-lg border p-1">
          {[1, 7, 28].map((d) => (
            <Link
              key={d}
              href={
                "/analytics?days=" +
                d +
                "&site=" +
                encodeURIComponent(q.site ?? "") +
                (q.live === "1" || !q.days ? "&live=1" : "")
              }
              className={
                "rounded-md px-3 py-1 text-sm " +
                (d === days ? "bg-foreground text-background" : "")
              }
            >
              {d === 1 ? "Yesterday" : d + " days"}
            </Link>
          ))}
        </nav>
      </div>
      {q.import && (
        <p role="status">
          {q.import === "saved"
            ? "Snapshot saved."
            : "Import failed. Check the dates, fields and duplicate rows."}
        </p>
      )}
      {trend.length < days && (
        <p className="rounded-md border border-amber-500 p-3 text-sm">
          Partial coverage. Missing days are excluded from totals.
        </p>
      )}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(
          [
            ["All requests", "requests"],
            ["Home requests¹", "home"],
            ["Googlebot", "google"],
            ["OAI-SearchBot", "openai"],
          ] as const
        ).map(([label, k]) => (
          <div className={panel} key={k}>
            <p className={note}>{label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
              {web.length ? fmt(sum(k)) : "—"}
            </p>
          </div>
        ))}
      </section>
      <div className="grid items-start gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-5">
          <section className={panel}>
            <h2 className="font-semibold">Daily requests</h2>
            <div className="mt-4 flex h-32 items-end gap-1">
              {trend.map((r) => (
                <div
                  key={r.day}
                  className="flex h-full flex-1 flex-col justify-end gap-1 text-center text-xs"
                  title={r.day + " · " + fmt(r.requests)}
                >
                  {days < 28 && <span>{fmt(r.requests)}</span>}
                  <div
                    className="rounded-t bg-teal-600"
                    style={{ height: (r.requests / max) * 70 + "%" }}
                  />
                  <span className={note}>{r.day.slice(-2)}</span>
                </div>
              ))}
            </div>
          </section>
          <section className={panel}>
            <h2 className="font-semibold">
              Sites &amp; search crawlers · {web.length} projects
            </h2>
            <p className={note}>
              All projects have daily request counts. Live events mark sites
              with additional public-page tracking. Requests include assets,
              APIs and bots. ¹Home counts exclude identified bots. Crawls show
              which search engines requested content. Rankings and citations
              require separate evidence.
            </p>
            <div className="mt-3 overflow-auto">
              <table className={table}>
                <thead>
                  <tr>
                    <th className="text-left">Project</th>
                    <th>Total</th>
                    <th>Home¹</th>
                    <th>Google</th>
                    <th>OpenAI</th>
                    <th>Bing</th>
                    <th>Perplexity</th>
                    <th>Days</th>
                  </tr>
                </thead>
                <tbody>
                  {web.map((r) => (
                    <tr className={row} key={r.site}>
                      <td className="text-left font-medium">
                        {r.site}
                        {instrumented.includes(r.site) && (
                          <span className="ml-2 text-xs text-teal-600">
                            Live events
                          </span>
                        )}
                      </td>
                      {[
                        r.requests,
                        r.home,
                        r.google,
                        r.openai,
                        r.bing,
                        r.perplexity,
                        r.days,
                      ].map((v, i) => (
                        <td key={i}>{fmt(v)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <aside className="min-w-0 space-y-4">
          <h2 className="font-semibold">
            Latest publisher &amp; platform reports
          </h2>
          <div className="flex flex-wrap gap-4 text-sm underline">
            <a href="https://kdpreports.amazon.com/">KDP</a>
            <a href="https://www.lulu.com/account/sales-payments">Lulu</a>
            <a href="https://search.google.com/search-console">
              Search Console
            </a>
            <a href="https://www.theresuscitationist.com/podcasts/">Hotwash</a>
          </div>
          <p className={note}>
            Latest snapshot per metric. Gray dates indicate older readings.
            ¹Page requests exclude identified bots and may include repeat
            visits.
          </p>
          {sources.map((s) => (
            <section key={s} className={panel}>
              <h3 className="mb-2 font-semibold">{s}</h3>
              {reports
                .filter((r) => r.source === s)
                .map((r) => (
                  <div
                    className="flex items-center justify-between gap-3 border-t py-2 text-sm"
                    key={r.label}
                  >
                    <div>
                      {r.label}
                      <div
                        className={
                          r.day === today
                            ? "text-xs text-teal-600"
                            : "text-xs text-muted-foreground"
                        }
                      >
                        {r.day}
                      </div>
                    </div>
                    <strong className="tabular-nums">
                      {r.label.includes("USD")
                        ? "$" + r.value.toFixed(2)
                        : fmt(r.value)}
                    </strong>
                  </div>
                ))}
            </section>
          ))}
          {!sources.length && <p>No platform readings yet.</p>}
          <Link className="mr-4 underline" href="/youtube">
            YouTube performance
          </Link>
          <Link className="underline" href="/affiliates">
            Affiliate conversions
          </Link>
        </aside>
      </div>
      <section className={panel}>
        <h2 className="font-semibold">
          Live site activity · {days} {days === 1 ? "day" : "days"} including
          today
        </h2>
        <p className={note}>
          Instrumented public pages only. Engaged means 15 seconds visible.
          Click counts measure intent. See publisher and host reports for sales
          and downloads.
        </p>
        {exclusions.length > 0 && (
          <p className={note}>
            Verified automated events excluded from this window:{" "}
            {fmt(exclusions.reduce((n, r) => n + r.value, 0))}
          </p>
        )}
        {!groups.length ? (
          <p className="mt-4 text-sm">Awaiting eligible page activity.</p>
        ) : (
          <div className="overflow-auto">
            <table className={table}>
              <thead>
                <tr>
                  <th className="text-left">Site / source</th>
                  {kinds.map((k) => (
                    <th key={k}>{descriptions[k]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.sort().map((g) => (
                  <tr className={row} key={g}>
                    <td className="text-left">{g}</td>
                    {kinds.map((k) => (
                      <td key={k}>
                        {fmt(
                          events.find(
                            (e) =>
                              e.site + " / " + e.channel === g && e.kind === k,
                          )?.hits ?? 0,
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <details className={panel}>
        <summary className="cursor-pointer font-medium">
          Import daily totals
        </summary>
        <p className={note}>
          Paste JSON with web and reports arrays. Web rows use date, project,
          requests, home, Google, OpenAI, Bing, Perplexity. Report rows use
          date, source, metric, value. Dates use YYYY-MM-DD. Re-importing a key
          replaces that reading. For verified daily attribution use source
          “Outcomes · site-slug” and label “Subscriptions · MM-DD”, “Book orders
          · MM-DD” or “Net revenue USD · MM-DD” using the reading date. Enter
          zero only with confirmed coverage.
        </p>
        <form action={upload}>
          <textarea
            name="snapshot"
            aria-label="Daily totals"
            required
            className="my-3 block h-32 w-full rounded border bg-background p-3 font-mono text-xs"
          />
          <button className="rounded bg-foreground px-4 py-2 text-sm text-background">
            Save totals
          </button>
        </form>
      </details>
    </div>
  );
}
