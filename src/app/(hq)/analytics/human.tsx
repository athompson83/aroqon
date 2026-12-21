import { Episodes } from "./episodes";
import { ShowClicks } from "./show-clicks";
import Link from "next/link";
import type { z } from "zod";
import { properties, summarize, epoch } from "@/lib/human";
import type { reach } from "@/lib/reach";
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const note = "text-sm text-muted-foreground";
const box = "rounded-xl border bg-card p-5 shadow-sm min-w-0";
function Ranking({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <section className={box}>
      <h3 className="font-semibold">{title}</h3>
      <p className={note}>Pageviews</p>
      {!rows.length && <p className="mt-4 text-sm">Awaiting public traffic</p>}
      <ol className="mt-4 max-h-72 space-y-3 overflow-auto pr-2">
        {rows.map(([k, n]) => (
          <li key={k}>
            <div className="flex justify-between gap-2 text-sm">
              <span className="break-all">
                {k === "other"
                  ? "Other public pages"
                  : k === "chatgpt"
                    ? "ChatGPT"
                    : k.startsWith("/")
                      ? k
                      : k[0].toUpperCase() + k.slice(1).replace("_", " ")}
              </span>
              <strong>{fmt(n)}</strong>
            </div>
            <div className="mt-1 h-1.5 rounded bg-muted">
              <div
                className="h-full rounded bg-teal-600"
                style={{ width: (n / Math.max(1, rows[0][1])) * 100 + "%" }}
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
export function Human({
  data,
  days,
  site,
  live,
}: {
  data: z.infer<typeof reach>;
  days: number;
  site?: string;
  live: boolean;
}) {
  const chosen = site && Object.hasOwn(properties, site) ? site : "the-resuscitationist";
  const date = (ago: number) =>
    new Date((epoch(data.today) - ago) * 86400000).toISOString().slice(0, 10);
  const end = date(live ? 0 : 1),
    span = live ? 1 : days;
  const link = (s: string, n: number) =>
    "/analytics?site=" + s + "&days=" + (n || days) + (n ? "" : "&live=1");
  const m = summarize(data.reports, chosen, end, span);
  const display = (n: number | null, suffix = "") => (n === null ? "—" : fmt(n) + suffix);
  const hit = (n: number) => (m.views ? fmt(n) : "—");
  const id = (n: number) => (m.visitors ? fmt(n) : "—");
  const ref = data.reports.filter((r) => r.source === "Web visitors · " + chosen && r.day === end);
  const platform = (k: string) =>
    ref.find((r) => r.label === k + " · prior " + (days === 1 ? "day" : "7 days"))?.value;
  return (
    <section className="space-y-4" id="human">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Human Traffic</h2>
          <p className={note}>
            {span > 1 ? date(span) + " – " : ""}
            {end} · Eastern {live ? "· in progress" : ""} · {m.observed}/{span} days with views
          </p>
        </div>
        <nav
          aria-label="Human traffic period"
          className="flex flex-wrap gap-1 rounded-lg border p-1"
        >
          {[0, 1, 7, 28].map((n) => (
            <Link
              className={
                "rounded-md px-3 py-1 text-sm " +
                ((live ? n === 0 : days === n) ? "bg-foreground text-background" : "")
              }
              key={n}
              href={link(chosen, n)}
            >
              {n === 0 ? "Today" : n === 1 ? "Yesterday" : n + " days"}
            </Link>
          ))}
        </nav>
      </div>
      <nav aria-label="Website" className="grid gap-3 sm:grid-cols-3">
        {Object.entries(properties).map(([slug, name]) => {
          const q = summarize(data.reports, slug, end, span);
          return (
            <Link
              key={slug}
              aria-current={slug === chosen ? "page" : undefined}
              href={link(slug, live ? 0 : days)}
              className={
                "rounded-xl border p-4 " +
                (slug === chosen ? "border-teal-600 bg-teal-500/10" : "hover:bg-muted")
              }
            >
              <div className="font-semibold">{name}</div>
              <p className={note}>
                {q.views
                  ? (q.visitors ? fmt(q.visitors) : "—") + " unique · " + fmt(q.views) + " views"
                  : "Awaiting traffic"}
              </p>
            </Link>
          );
        })}
      </nav>
      {!live && days !== 28 && platform("Unique visitors") != null && (
        <p className={note}>
          Vercel comparison · {fmt(platform("Unique visitors")!)} visitors ·{" "}
          {display(platform("Pageviews") ?? null)} views. Its daily identifiers can count repeat
          readers across days.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {[
          ["Unique visitors", id(m.visitors)],
          ["Engaged · 15s+", id(m.engaged)],
          ["New", id(m.fresh)],
          ["Returning", id(m.returning)],
          ["Pageviews", hit(m.views)],
        ].map(([k, v]) => (
          <div key={k} className={box}>
            <div className={note}>{k}</div>
            <strong className="mt-1 block text-2xl tabular-nums">{v}</strong>
          </div>
        ))}
      </div>
      <p className={note}>
        Estimated browsers per site. First seen during the period counts as new. A prior visit
        before the period counts as returning. A visible page for 15 consecutive seconds qualifies
        as engaged. Known bots and privacy opt-outs are filtered. Blocked storage leaves{" "}
        {hit(m.unknown)} views without visitor estimates. Devices, cleared storage and overlapping
        writes can affect counts.
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        <Ranking title="Traffic sources" rows={m.channels} />
        <Ranking title="Most visited pages" rows={m.paths} />
        <section className={box}>
          <h3 className="font-semibold">Reader conversions</h3>
          <dl className="mt-3 text-sm">
            {[
              ["Newsletter clicks", hit(m.newsletter)],
              ["Confirmed signups", display(m.subs)],
              ["Signups / visitors", display(m.signupRate, "%")],
              ["Amazon & Lulu clicks", hit(m.books)],
              ["Confirmed book orders", display(m.orders)],
              ["Orders / visitors", display(m.orderRate, "%")],
              ["Net revenue / 1,000 visitors", m.rpm === null ? "—" : "$" + m.rpm.toFixed(2)],
            ].map(([k, v]) => (
              <div className="flex justify-between gap-2 border-t py-2" key={k}>
                <dt>{k}</dt>
                <dd className="font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <p className={note}>
            Rates require daily site-attributed outcomes and visitor coverage throughout the period.
            A dash means insufficient data. Clicks measure interest only.
          </p>
        </section>
      </div>
      {chosen === "the-resuscitationist" && (
        <>
          <ShowClicks rows={data.reports} end={end} days={span} live={live} />
          <Episodes rows={data.reports} today={data.today} end={end} days={span} live={live} />
        </>
      )}
    </section>
  );
}
