import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, ArrowRight, Activity, Cpu, MapPin, type LucideIcon } from "lucide-react";

import { isOwner } from "@/lib/auth";
import { loadDashboard, readReach } from "@/lib/hq";
import { history } from "@/lib/newsletter-delivery";
import { checksFor, emailIssues, referrals, snapshot } from "@/lib/newsletters";
import { ageLabel, latestBySource } from "@/lib/status";

export const dynamic = "force-dynamic";

const panel = "min-w-0 rounded-xl border bg-card p-4 sm:p-5";
const action = "inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline";
const note = "text-sm text-muted-foreground";
const publications = [
  { name: "The 239", site: "the-239", host: "the-239.vercel.app", icon: MapPin },
  {
    name: "The AI Signal",
    site: "the-ai-signal",
    host: "the-ai-signal-three.vercel.app",
    icon: Cpu,
  },
];
const counts = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
function value(n?: number, unit = "") {
  return n === undefined ? "—" : counts.format(n) + unit;
}
function date(day: string) {
  return new Date(day + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function Publication({ name, host, icon: Icon }: { name: string; host: string; icon: LucideIcon }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <span className="rounded-lg bg-accent p-2 text-primary">
          <Icon size={18} aria-hidden />
        </span>
        {name}
      </h2>
      <a
        className={action}
        aria-label={name + " archive"}
        href={"https://" + host + "/newsletter-archive/"}
        target="_blank"
        rel="noopener noreferrer"
      >
        Archive <ArrowUpRight size={15} aria-hidden />
      </a>
    </header>
  );
}

function Metrics({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-4 border-y py-4">
      {items.map(([label, amount]) => (
        <div key={label} className="flex flex-col-reverse gap-1">
          <dt className={note}>{label}</dt>
          <dd className="text-2xl font-semibold tracking-tight tabular-nums">{amount}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function Newsletters() {
  if (!(await isOwner())) redirect("/login");
  const [reach, logs, dashboard] = await Promise.all([
    readReach(28).catch(() => null),
    history().catch(() => null),
    loadDashboard().catch(() => null),
  ]);
  const rows = reach?.reports ?? [];
  const { day, values } = snapshot(rows.filter((r) => r.source === "Newsletter"));
  const issues = emailIssues(rows);
  const now = Date.now();
  const reports = latestBySource(
    dashboard?.briefs.filter((b) => b.source.startsWith("newsletter-")) ?? [],
    now,
  );
  const sources = rows
    .filter(
      (r) =>
        r.source === "Newsletter sources" && r.day === day && r.label.endsWith(" · new · 28 days"),
    )
    .sort((a, b) => b.value - a.value);
  return (
    <div className="hq-page space-y-5 py-5 [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Newsletters</h1>
        <nav aria-label="Newsletter tools" className="flex flex-wrap gap-5">
          <Link className={action} href="/partnerships">
            Sponsor inquiries <ArrowRight size={15} aria-hidden />
          </Link>
          <Link className={action} href="/analytics#delivery">
            Delivery controls <ArrowRight size={15} aria-hidden />
          </Link>
        </nav>
      </header>
      {!reach && (
        <p role="status" className="text-warn">
          Newsletter metrics are unavailable. Delivery checks and reports load separately.
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section className={panel + " space-y-4 md:col-span-2 xl:col-span-1"}>
          <Publication
            name="The Resuscitationist"
            icon={Activity}
            host="www.theresuscitationist.com"
          />
          <p className={note}>beehiiv · {day ? "As of " + date(day) : "No snapshot available"}</p>
          <Metrics
            items={[
              ["Active subscribers", value(values.get("Active subscribers"))],
              ["Net growth · 28 days", value(values.get("Net growth · 28 days"))],
              ["Open rate · 28 days", value(values.get("Open rate (%) · 28 days"), "%")],
              ["Click rate · 28 days", value(values.get("Click rate (%) · 28 days"), "%")],
            ]}
          />
          <div className="space-y-2 text-sm">
            <p className="font-medium">New subscribers by source · 28 days</p>
            {sources.map((r) => (
              <div className="flex justify-between gap-2" key={r.label}>
                <span className="text-muted-foreground">{r.label.split(" · ")[0]}</span>
                <strong>{value(r.value)}</strong>
              </div>
            ))}
            <p className={note}>
              All sources · {value(values.get("New · 28 days"))} new ·{" "}
              {value(values.get("Churned · 28 days"))} lost
            </p>
          </div>
        </section>
        {publications.map((pub) => {
          const checks = checksFor(logs ?? [], pub.name);
          const last = checks[0];
          const totals = reach ? referrals(rows, pub.site, reach.today) : new Map<string, number>();
          return (
            <section key={pub.site} className={panel + " space-y-4"}>
              <Publication {...pub} />
              <p className={note}>Website activity · Last 28 days</p>
              <Metrics
                items={[
                  ["Visits", value(totals.get("visit"))],
                  ["Signup clicks", value(totals.get("signup_click"))],
                  ["Share clicks", value(totals.get("share_click"))],
                  ["Sponsor opens", value(totals.get("sponsor_open"))],
                ]}
              />
              <div className="space-y-2 text-sm">
                <h3 className="font-medium">Latest Resend check</h3>
                {last ? (
                  <>
                    <p
                      className={
                        last.status === "Review required" ? "text-warn" : "text-foreground"
                      }
                    >
                      {last.issue} · {last.status}
                    </p>
                    <p className={note}>
                      {last.time}
                      {last.eligible && " · " + last.eligible + " eligible"}
                    </p>
                    {checks.length > 1 && (
                      <details>
                        <summary className="text-primary">
                          Previous checks ({checks.length - 1})
                        </summary>
                        {checks.slice(1).map((c, i) => (
                          <div key={i} className="mt-2 border-t pt-2">
                            {c.issue} · {c.status}
                            <p className={note}>
                              {c.time}
                              {c.eligible && " · " + c.eligible + " eligible"}
                            </p>
                          </div>
                        ))}
                      </details>
                    )}
                  </>
                ) : (
                  <p className={note}>
                    {logs ? "No recent production checks." : "Delivery history unavailable."}
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <p className={note}>
        A dash means no reading. Website clicks can repeat. Eligible counts come from the delivery
        check and do not confirm receipt.
      </p>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        <section className={panel}>
          <h2 className="text-lg font-semibold">The Resuscitationist · Email editions</h2>
          <p className={"mt-1 " + note}>Recipients at send time · Web-only posts excluded</p>
          <div className="mt-4 max-h-[32rem] overflow-auto">
            <table className="w-full text-right text-sm tabular-nums [overflow-wrap:normal] max-md:block max-md:[&_tbody]:block max-md:[&_td]:text-left max-md:[&_td]:py-1 [&_td]:py-3 [&_th]:py-3 [&_tr>*]:px-2">
              <thead className="sticky top-0 bg-muted max-md:sr-only text-xs text-muted-foreground">
                <tr>
                  <th className="text-left">Edition</th>
                  <th>Recipients</th>
                  <th>Delivered</th>
                  <th>Unique opens</th>
                  <th>Open rate</th>
                  <th>Verified clicks</th>
                  <th>Unsubscribes</th>
                </tr>
              </thead>
              <tbody>
                {issues.map(({ date: edition, day, values: v }) => {
                  const rate = v.get("Unique open rate (%)");
                  return (
                    <tr
                      key={edition}
                      className="max-md:grid max-md:grid-cols-2 max-md:pb-3 border-b last:border-b-0 hover:bg-muted/50"
                    >
                      <th
                        scope="row"
                        className="col-span-2 whitespace-nowrap text-left font-medium"
                      >
                        {date(edition)}
                        <span className="block text-xs font-normal text-muted-foreground">
                          As of {date(day)}
                        </span>
                      </th>
                      <td>
                        <span className="block text-xs text-muted-foreground md:hidden" aria-hidden>
                          Recipients
                        </span>
                        {value(v.get("Recipients"))}
                      </td>
                      <td>
                        <span className="block text-xs text-muted-foreground md:hidden" aria-hidden>
                          Delivered
                        </span>
                        {value(v.get("Delivered"))}
                      </td>
                      <td>
                        <span className="block text-xs text-muted-foreground md:hidden" aria-hidden>
                          Unique opens
                        </span>
                        {value(v.get("Unique opens"))}
                      </td>
                      <td className="min-w-24 font-medium">
                        <span className="block text-xs text-muted-foreground md:hidden" aria-hidden>
                          Open rate
                        </span>
                        {value(rate, "%")}
                        {rate !== undefined && (
                          <div
                            aria-hidden
                            className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary"
                          >
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{ width: Math.min(100, Math.max(rate, 0)) + "%" }}
                            />
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="block text-xs text-muted-foreground md:hidden" aria-hidden>
                          Verified clicks
                        </span>
                        {value(v.get("Unique verified clicks"))}
                      </td>
                      <td>
                        <span className="block text-xs text-muted-foreground md:hidden" aria-hidden>
                          Unsubscribes
                        </span>
                        {value(v.get("Unsubscribes"))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!issues.length && (
              <p className="py-3 text-sm">
                {reach ? "No email editions reported yet." : "Edition data unavailable."}
              </p>
            )}
          </div>
        </section>
        <section className={panel}>
          <h2 className="text-lg font-semibold">Latest newsletter reports</h2>
          <div className="mt-2 divide-y">
            {reports.map(({ source, label, latest }) => (
              <Link
                key={source}
                href={"/reports?source=" + encodeURIComponent(source) + "&id=" + latest.id}
                className="group block py-3 text-sm"
              >
                <span className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{label}</span>
                  {ageLabel(latest.created_at, now)} ago
                </span>
                <span className="font-medium group-hover:text-primary">{latest.headline}</span>
              </Link>
            ))}
            {!reports.length && (
              <p className={note}>
                {dashboard ? "No newsletter reports yet." : "Reports unavailable."}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
