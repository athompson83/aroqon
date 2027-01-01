import type { ReactNode } from "react";
import { campaignReport, affiliateData } from "@/lib/hq";
import { positions } from "@/lib/affiliate-events";
import { groupTraffic, snapshots, type Measurement } from "@/lib/campaigns";
import { properties } from "@/lib/human";
import { sources } from "@/lib/practice";
import { dayBefore } from "@/lib/traffic-detail";

const small = "text-xs leading-5 text-muted-foreground";
const link = "font-medium text-teal-700 underline underline-offset-4 dark:text-teal-300";
const sub = "border-t pt-3 [&>summary]:cursor-pointer [&>summary]:font-semibold";
const fmt = (n?: number | null) => (n == null ? "—" : n.toLocaleString("en-US"));
const pct = (n?: number, d?: number) => (n == null || !d ? "—" : ((n * 100) / d).toFixed(1) + "%");
const brand = (s: string) => properties[s as keyof typeof properties] ?? s;
const label = (id: string) =>
  id
    .replace(/^brief_/, "Newsletter · ")
    .replace(/^weekly_/, "Email · ")
    .replaceAll("_", " ");
function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto my-2">
      <table className="w-full text-right text-sm tabular-nums">
        <thead className={small}>
          <tr>
            {headers.map((h) => (
              <th className="p-2 whitespace-nowrap first:text-left" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t hover:bg-muted/30">
              {row.map((cell, j) => (
                <td
                  className={
                    j === 0
                      ? "min-w-44 max-w-xs p-2 text-left [overflow-wrap:anywhere]"
                      : "whitespace-nowrap p-2"
                  }
                  key={j}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export async function Campaigns({
  site,
  end,
  days,
  rows,
}: {
  site: string;
  end: string;
  days: number;
  rows: Measurement[];
}) {
  const [data, book] = await Promise.all([
    campaignReport(end, days).catch(() => null),
    affiliateData().catch(() => null),
  ]);
  const start = dayBefore(end, days - 1);
  const all = groupTraffic(data?.traffic ?? []);
  const current = all.filter((r) => r.site === site);
  const { reels, shorts } = snapshots(rows);
  const recent = rows.filter(
    (r) => r.source.startsWith("Newsletter 20") && r.source.slice(11) >= dayBefore(end, 34),
  );
  const issues = [
    ...new Set(
      recent.map((r) => r.source.slice(11)).concat(data?.promotions.map((r) => r.issue) ?? []),
    ),
  ]
    .sort()
    .reverse();
  const find = (source: string, key: string) =>
    rows.find((r) => r.source === source && r.label === key);
  const ecg = reels.find((r) => r.id === "DhhyJO4FlIb");
  const channelNames = ["MasterTheNREMT", "NCLEX-RN Study Lab"];
  const channels = channelNames.map((name) => {
    const batch = rows
      .filter((r) => r.source === name + " · YouTube")
      .sort((a, b) => b.day.localeCompare(a.day));
    const day = batch[0]?.day;
    const metric = (key: string) => fmt(batch.find((r) => r.day === day && r.label === key)?.value);
    return [
      name,
      day ?? "—",
      ...[
        "Subscribers · current",
        "Views · 28 days",
        "Watch hours · 28 days",
        "Public shorts",
        "Public videos",
      ].map(metric),
    ];
  });
  const videos = new Map<string, Measurement>();
  for (const r of rows) {
    if (!r.source.startsWith("Campaign · Videos · ") || !r.label.endsWith(" · Views")) continue;
    const id = r.label.split(" · ")[0];
    if (/^[\w-]{11}$/.test(id) && (!videos.has(id) || videos.get(id)!.day < r.day))
      videos.set(id, r);
  }
  const before = (key: string) => find("Campaign · Baseline · DhhyJO4FlIb", key)?.value;
  const delta = (key: string) => {
    const prior = before(key),
      now = ecg?.values[key];
    if (prior == null || now == null) return "—";
    return (now > prior ? "+" : "") + fmt(now - prior);
  };
  const quiz = all.find(
    (t) => t.campaign === "ecg_reel" && t.via === "instagram" && t.site === "masteringcardiology",
  )?.current;
  const pub = data?.promotions.filter((p) => p.state === "published");
  const blocked = data?.promotions.filter((p) => p.state === "blocked");
  const affiliate = Object.values(book?.payload?.amazonStore ?? {}).sort((a, b) =>
    b.through.localeCompare(a.through),
  )[0];
  const portfolio = rows.filter(
    (r) =>
      (r.source.startsWith("HANDOFF S1E1 · ") && /views$|impressions$|clicks$/i.test(r.label)) ||
      (r.source.startsWith("Episode · Hotwash · S") && r.label === "Downloads · prior 7 days") ||
      (r.source === "Scrubs & Shears · TikTok" && r.label === "NCLEX-RN · live") ||
      (r.source === "Search & AI · 90 days" && r.label.endsWith(" · Actual")),
  );
  const traffic = (entries: typeof all) => (
    <Table
      headers={[
        "Campaign / origin",
        "Views",
        "Prior views",
        "15s+",
        "Engaged",
        "Study",
        "Signup intent",
        "Retail clicks",
        "Downloads",
        "Pricing",
      ]}
      rows={entries.map(({ campaign, via, current: m, prior, site: s }) => [
        <div key="tag">
          <b>{label(campaign)}</b>
          <div className={small}>
            {brand(s)} · {via}
          </div>
        </div>,
        fmt(m.view),
        fmt(prior.view),
        fmt(m.engaged),
        pct(m.engaged, m.view),
        fmt(m.study),
        m.newsletter || m.signup ? fmt((m.newsletter ?? 0) + (m.signup ?? 0)) : "—",
        m.amazon || m.lulu ? fmt((m.amazon ?? 0) + (m.lulu ?? 0)) : "—",
        fmt(m.download),
        fmt(m.pricing),
      ])}
    />
  );
  return (
    <section
      id="campaigns"
      className="scroll-mt-28 min-w-0 space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Campaigns</h2>
          <p className={small}>
            Landing activity · {brand(site)} · {start === end ? end : start + " to " + end} ET
          </p>
        </div>
        <a href="#human" className={link + " text-sm"}>
          Change site or dates
        </a>
      </div>
      {!data ? (
        <p role="alert">Campaign counters unavailable. Try refreshing.</p>
      ) : current.length ? (
        traffic(current)
      ) : (
        <p className="rounded-lg border border-dashed p-3 text-sm">
          No campaign events recorded for this site during the selected period. Tracking began
          December 30, 2026.
        </p>
      )}
      <p className={small}>
        Prior views cover the preceding {days === 1 ? "day" : days + " days"}. Counts cover the
        landing page only. Instagram referrals and YouTube video traffic without a recognized tag
        cannot be tied to an individual post. A dash means unavailable.
      </p>
      {!!all.length && (
        <details className={sub}>
          <summary>All sites · {all.length} traffic sources</summary>
          {traffic(all)}
        </details>
      )}
      <div className="border-t pt-4">
        <h3 className="font-semibold">Portfolio campaigns</h3>
        <p className={small}>
          Latest platform readings across sites, independent of the traffic dates. Views are
          cumulative per post. Audiences can overlap.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {ecg && (
          <a href="#campaign-social" className="rounded-lg border p-3 hover:bg-muted/40">
            <div className={small}>ECG Lab · Instagram · {ecg.day}</div>
            <div className="my-1 text-xl font-semibold">{fmt(ecg.values.Views)} views</div>
            <div className="text-sm">
              {fmt(ecg.values.Comments)} comments · {fmt(ecg.values.Shares)} shares
            </div>
          </a>
        )}
        <a href="#campaign-briefs" className="rounded-lg border p-3 hover:bg-muted/40">
          <div className={small}>Newsletter promotion · Last 35 days</div>
          <div className="my-1 text-xl font-semibold">{fmt(pub?.length)} published</div>
          <div className="text-sm">
            {fmt(blocked?.length)} blocked · {fmt(data?.promotions.length)} placements
          </div>
        </a>
        <a href="/affiliates" className="rounded-lg border p-3 hover:bg-muted/40">
          <div className={small}>Amazon US · Month through {affiliate?.through ?? "—"}</div>
          <div className="my-1 text-xl font-semibold">
            {affiliate ? "$" + (affiliate.cents / 100).toFixed(2) : "—"} commission
          </div>
          <div className="text-sm">
            {fmt(affiliate?.clicks)} clicks · {fmt(affiliate?.ordered)} ordered ↗
          </div>
          {affiliate?.through.startsWith("2026-12") && (
            <div className={small}>Includes Dec 24 spike of 852 clicks</div>
          )}
        </a>
      </div>
      <div id="campaign-social" className="scroll-mt-28">
        <h3 className="font-semibold">Instagram promotions</h3>
        {reels.length ? (
          <Table
            headers={[
              "Reel",
              "As of",
              "Views",
              "Viewers",
              "Interactions",
              "Comments",
              "Shares",
              "Saves",
              "Follows",
            ]}
            rows={reels.map(({ id, name, day, values: v }) => [
              <a
                key={id}
                className={link}
                href={"https://www.instagram.com/reel/" + encodeURIComponent(id) + "/"}
                target="_blank"
                rel="noopener"
              >
                {id === "DhhyJO4FlIb" ? "ECG Lab · A/B rhythm challenge" : name} ↗
              </a>,
              day,
              ...["Views", "Viewers", "Interactions", "Comments", "Shares", "Saves", "Follows"].map(
                (k) => fmt(v[k]),
              ),
            ])}
          />
        ) : (
          <p className={small}>No Instagram readings available.</p>
        )}
        {ecg && before("Views") != null && (
          <div className="mt-4 rounded-lg border p-3">
            <h4 className="font-semibold">ECG Reel · A/B question and free quiz</h4>
            <p className={small}>
              Caption changed December 30. Changes below compare the latest Instagram totals with
              the reading before the edit.
            </p>
            <Table
              headers={[
                "Instagram",
                "Views",
                "Interactions",
                "Comments",
                "Shares",
                "Saves",
                "Follows",
              ]}
              rows={[
                [
                  "Before edit",
                  ...["Views", "Interactions", "Comments", "Shares", "Saves", "Follows"].map((k) =>
                    fmt(before(k)),
                  ),
                ],
                [
                  "Change since edit",
                  ...["Views", "Interactions", "Comments", "Shares", "Saves", "Follows"].map(delta),
                ],
              ]}
            />
            <div className="text-sm font-medium">
              MasteringCardiology.com/reel · {start} to {end}
            </div>
            <Table
              headers={["Source", "Quiz visits", "15s+", "First answers", "Participation"]}
              rows={[
                [
                  "Instagram · ecg_reel",
                  fmt(quiz?.view),
                  fmt(quiz?.engaged),
                  fmt(quiz?.study),
                  pct(quiz?.study, quiz?.view),
                ],
              ]}
            />
            <p className={small}>
              First answers count once per quiz page load and appear under Study. Participation
              divides first answers by tagged visits. A shared address can bring in other viewers.
              Comments alone cannot confirm a visit or sale.
            </p>
          </div>
        )}
      </div>
      <div className={sub}>
        <h3 className="font-semibold">YouTube · exam prep channels</h3>
        <Table
          headers={[
            "Channel",
            "As of",
            "Subscribers",
            "28-day views",
            "28-day hours",
            "Public Shorts",
            "Public videos",
          ]}
          rows={channels}
        />
        <p className={small}>
          Channel totals use Studio’s rolling 28 days. Individual videos show lifetime views and may
          update at a different time.
        </p>
        {videos.size > 0 && (
          <Table
            headers={["Long-form video", "Channel", "As of", "Views"]}
            rows={Array.from(videos, ([id, r]) => [
              <a
                key={id}
                className={link}
                href={"https://www.youtube.com/watch?v=" + id}
                target="_blank"
                rel="noopener"
              >
                {r.label.split(" · ").slice(1, -1).join(" · ")} ↗
              </a>,
              r.source.slice("Campaign · Videos · ".length),
              r.day,
              fmt(r.value),
            ])}
          />
        )}
      </div>
      <details className={sub}>
        <summary>
          YouTube Shorts · {shorts.reduce((n, r) => n + r.batch.length, 0)} tracked videos
        </summary>
        <p className={small}>
          Published videos grouped by channel and campaign. Counts cover the tracked sample only.
          Expand a series for individual results.
        </p>
        {shorts.map((s) => (
          <details key={s.name} className="my-3">
            <summary className="cursor-pointer text-sm font-medium">
              {s.name === "NREMT" || s.name === "NCLEX-RN"
                ? "The Resuscitationist · " + s.name
                : s.name}{" "}
              · {s.batch.length} {s.batch.length === 1 ? "Short" : "Shorts"} · {fmt(s.views)} views
              · {s.first === s.last ? s.first : s.first + " to " + s.last}
            </summary>
            <Table
              headers={["Video", "As of", "Views"]}
              rows={s.batch.map((r) => [
                <a
                  key={r.label}
                  className={link}
                  target="_blank"
                  rel="noopener"
                  href={
                    "https://www.youtube.com/shorts/" + encodeURIComponent(r.label.split(" · ")[0])
                  }
                >
                  {r.label.split(" · ").slice(1, -1).join(" · ")} ↗
                </a>,
                r.day,
                fmt(r.value),
              ])}
            />
          </details>
        ))}
      </details>
      <div id="campaign-briefs" className={sub + " scroll-mt-28"}>
        <h3 className="font-semibold">Newsletter delivery and promotion</h3>
        {issues.length > 0 && (
          <Table
            headers={[
              "Issue",
              "Delivered",
              "Verified clicks",
              "Verified CTR",
              "Web views",
              "Social delivery",
            ]}
            rows={issues.map((issue) => {
              const get = (k: string) => find("Newsletter " + issue, k)?.value;
              const posts = data?.promotions.filter((p) => p.issue === issue) ?? [];
              return [
                issue,
                fmt(get("Delivered")),
                fmt(get("Unique verified clicks")),
                get("Verified CTR (%)") == null ? "—" : fmt(get("Verified CTR (%)")) + "%",
                fmt(get("Web views")),
                posts.length
                  ? posts.filter((p) => p.state === "published").length +
                    " / " +
                    posts.length +
                    " published"
                  : "—",
              ];
            })}
          />
        )}
        {!!data?.promotions.length && (
          <details>
            <summary className="cursor-pointer text-sm">Placement status by network</summary>
            <Table
              headers={["Campaign", "Network", "State", "Variant", "Updated"]}
              rows={data.promotions.map((p) => [
                label(p.campaign),
                p.channel,
                p.state,
                p.variant ?? "—",
                p.updated,
              ])}
            />
          </details>
        )}
        <p className={small}>
          Confirmed newsletter signups by tag · {start} to {end} ET
        </p>
        {data?.signups.length ? (
          <Table
            headers={["Source / campaign", "Confirmed"]}
            rows={data.signups.map((r) => [r.name, fmt(r.hits)])}
          />
        ) : (
          <p className={small}>No verified campaign-level signup report for this period.</p>
        )}
      </div>
      <details className={sub}>
        <summary>Podcast, nursing and search campaigns</summary>
        <Table
          headers={["Campaign", "Metric", "Latest", "As of"]}
          rows={portfolio
            .sort((a, b) => a.source.localeCompare(b.source))
            .map((r) => [r.source, r.label, fmt(r.value), r.day])}
        />
        <a className={link} href="#podcasts">
          Podcast reports
        </a>
      </details>
      <details className={sub}>
        <summary>
          Practice and affiliate actions · {start} to {end}
        </summary>
        <p className={small}>
          Practice activity in Eastern time. Book placements in Pacific time from Dec 30, 2026.
          Clicks show intent only.
        </p>
        {data?.practice.length ? (
          <Table
            headers={["Practice campaign", "Action", "Events"]}
            rows={data.practice.map((p) => [sources[p.name] ?? p.name, p.kind, fmt(p.hits)])}
          />
        ) : (
          <p className={small}>No tagged practice records in this period.</p>
        )}
        {data?.placements.length ? (
          <Table
            headers={["Placement", "Product views", "Clicks", "Click rate"]}
            rows={data.placements.map((p) => [
              positions[p.name as keyof typeof positions] ?? p.name,
              fmt(p.views),
              fmt(p.clicks),
              pct(p.clicks, p.views),
            ])}
          />
        ) : (
          <p className={small}>No eligible placement records in this period.</p>
        )}
        <div className="flex flex-wrap gap-4">
          <a className={link} href="/affiliates">
            Orders and commissions ↗
          </a>
          <a href="#nremt" className={link}>
            NREMT subscription funnel
          </a>
        </div>
      </details>
    </section>
  );
}
