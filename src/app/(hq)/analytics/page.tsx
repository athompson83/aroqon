import { Campaigns } from "./campaigns";
import { FieldNotes } from "./field-notes";
import { Nremt } from "./nremt";
import { StudyLinks } from "./study-links";
import { Opportunities } from "./opportunities";
import { Delivery } from "./delivery";
import { Human } from "./human";
import { Metricool } from "./metricool";
import { ShowClicks } from "./show-clicks";
import { Episodes } from "./episodes";
import { Publishers } from "./publishers";
import { Infrastructure } from "./infrastructure";
import { properties } from "@/lib/human";
import { dayBefore } from "@/lib/traffic-detail";
import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { readReach } from "@/lib/hq";
import { upload } from "./actions";

export const dynamic = "force-dynamic";
const panel = "rounded-xl border bg-card p-5 shadow-sm";
const note = "text-sm text-muted-foreground";
export default async function Analytics({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; site?: string; live?: string; import?: string }>;
}) {
  if (!(await isOwner())) redirect("/login");
  const q = await searchParams;
  const days = q.days === "28" ? 28 : q.days === "1" ? 1 : 7;
  const data = await readReach(days).catch(() => null);
  if (!data) return <p className="p-8">Analytics unavailable. Check the database connection.</p>;
  const { web, trend, today } = data;
  const site =
    typeof q.site === "string" && Object.hasOwn(properties, q.site)
      ? q.site
      : "the-resuscitationist";
  const live = q.live !== "0" && (q.live === "1" || !q.days);
  const end = live ? today : dayBefore(today, 1);
  const span = live ? 1 : days;
  const metricool = data.reports.filter((r) => r.source.startsWith("Metricool · "));
  const reports = data.reports.filter(
    (r) =>
      !r.source.startsWith("Metricool · ") &&
      !r.source.startsWith("Campaign · ") &&
      r.source !== "Event exclusions" &&
      !r.source.startsWith("Episode · ") &&
      !r.source.startsWith("Audience · ") &&
      !r.source.startsWith("Outcomes · "),
  );
  // Keep the underlying counts intact. Each verified correction is keyed by day and bucket.
  const exclusions = data.reports.filter((r) => {
    const age = (Date.parse(today) - Date.parse(r.day)) / 86400000;
    return r.source === "Event exclusions" && age >= 0 && age < days && r.value > 0;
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
  const general = events.filter((e) => !e.kind.startsWith("study."));
  const links = [
    ["human", "Traffic"],
    ["campaigns", "Campaigns"],
    ["nremt", "NREMT funnel"],
    ["field-notes", "Field Notes"],
    ["study-links", "Quiz & referrals"],
    ["opportunities", "Opportunities"],
    ...(metricool.length ? [["metricool", "Social"]] : []),
    ["podcasts", "Podcasts"],
    ["publishers", "Publishers"],
    ["infrastructure", "Infrastructure"],
    ["import", "Import"],
  ];
  return (
    <div className="hq-page space-y-6 py-5">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Audience &amp; sales</h1>
        <nav
          aria-label="Analytics sections"
          className="flex max-w-full flex-wrap gap-x-4 gap-y-1 text-sm font-medium lg:gap-x-6"
        >
          {links.map(([id, label]) => (
            <a
              href={"#" + id}
              key={id}
              className="border-b-2 border-transparent py-2 text-muted-foreground transition-colors hover:border-teal-500 hover:text-foreground focus-visible:text-foreground"
            >
              {label}
            </a>
          ))}
        </nav>
      </header>
      {q.import && (
        <p role="status" className="rounded-lg border bg-card p-3">
          {q.import === "saved"
            ? "Snapshot saved."
            : "Import failed. Check the dates, fields and duplicate rows."}
        </p>
      )}
      <Human data={data} days={days} site={site} live={live} />
      <Campaigns site={site} end={end} days={span} rows={data.reports} />
      <Nremt end={end} days={span} />
      <FieldNotes rows={data.reports} />
      <StudyLinks events={events} days={days} today={today} />
      <Opportunities events={general} days={days} today={today} />
      <Metricool rows={metricool} />
      <section id="podcasts" className="scroll-mt-28 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Podcasts · The Resuscitationist
            </h2>
            <p className={note}>
              Website activity uses the traffic period above. Each publisher reports on its own
              schedule.
            </p>
          </div>
          <a href="#episodes" className="text-sm text-teal-700 hover:underline dark:text-teal-300">
            Episode performance ↓
          </a>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>section]:min-w-0">
          <ShowClicks rows={data.reports} end={end} days={span} live={live} />
          <Episodes rows={data.reports} today={today} end={end} days={span} live={live} />
        </div>
      </section>
      <Publishers rows={reports} today={today} />
      <Delivery />
      <Infrastructure
        web={web}
        trend={trend}
        today={today}
        days={days}
        site={site}
        live={live}
        events={general}
        excluded={exclusions.reduce((n, r) => n + r.value, 0)}
      />
      <details id="import" className={panel + " scroll-mt-28"}>
        <summary className="cursor-pointer font-medium">Import daily totals</summary>
        <p className={note + " max-w-prose"}>
          Paste JSON with web and reports arrays. Web rows use date, project, requests, home,
          Google, OpenAI, Bing, Perplexity. Report rows use date, source, metric, value. Dates use
          YYYY-MM-DD. Re-importing a key replaces that reading. For verified daily attribution use
          source “Outcomes · site-slug” and label “Subscriptions · MM-DD”, “Book orders · MM-DD” or
          “Net revenue USD · MM-DD” using the reading date. Enter zero only with confirmed coverage.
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
      <a
        className="block w-fit text-sm font-medium text-teal-700 hover:underline dark:text-teal-300"
        href="#human"
      >
        ↑ Back to traffic
      </a>
    </div>
  );
}
