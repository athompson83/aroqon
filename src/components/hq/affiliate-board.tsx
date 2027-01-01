"use client";
import { sites, positions, type Activity } from "@/lib/affiliate-events";
import { useState } from "react";
import {
  currentTags,
  channels,
  pilotVideos,
  drafts,
  placements,
  placementReview,
  reviewViews,
  disclosure,
  link,
  audit,
  totals,
  key,
  parseCsv,
  csvHeader,
  amazonPreview,
  workspace,
  type Workspace,
  type Product,
  type Report,
} from "@/lib/affiliates";
import { saveAffiliates } from "@/lib/actions";

const field = "rounded-md border bg-background px-3 py-2 min-w-0 max-w-full text-sm";
const btn = "rounded-md border bg-card px-3 py-2 hover:bg-muted text-sm disabled:opacity-50";
const primary =
  "rounded-md bg-primary text-primary-foreground px-4 py-2 font-medium hover:opacity-90 disabled:opacity-50";
const card = "min-w-0 rounded-xl border bg-card p-4 sm:p-5 space-y-4";
const label = "text-xs font-medium text-muted-foreground";
const tags = Object.keys(channels);
const money = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD" });
const percent = (rate: number | null) =>
  rate === null ? "—" : (rate * 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";
const reviewLabel = {
  zero: "Check link",
  decline: "Rate down",
  gathering: "Gathering views",
  measured: "Checkpoint met",
  missing: "No view data",
  archive: "Historical",
};
function recommendation(row: ReturnType<typeof placementReview>[number]) {
  if (row.state === "zero")
    return `Verify the link and tracking ID. If both match, test a clearer product description near the study material and compare the next ${reviewViews} views.`;
  if (row.state === "decline" && row.previous)
    return `Last month had ${row.previous.clicks} clicks on ${row.previous.views} views (${percent(row.previous.rate)}). Check for changes in product mix and link visibility on mobile before editing the page.`;
  if (row.state === "gathering" && row.current) {
    const remaining = reviewViews - row.current.views;
    return `Review again after ${remaining} more product ${remaining === 1 ? "view" : "views"} this month. Check the link while traffic builds.`;
  }
  return "Compare product activity below with Amazon’s monthly totals for this tracking ID.";
}
const empty: Product = { title: "", asin: "", topic: "", tags: [], retired: false };
function download(text: string) {
  const a = document.createElement("a");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  a.href = url;
  a.download = "affiliate-months.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
function LessonReview({
  activity,
  weeks,
  channel,
}: {
  activity: Activity | null;
  weeks: Workspace["amazonWeeks"];
  channel: string;
}) {
  const events = (activity ?? [])
    .flatMap((r) => (channel && r.tag !== channel ? [] : (r.detail ?? [])))
    .filter((e) => e.day >= "2026-12-30");
  const periods = (weeks ?? [])
    .filter((row) => (row.tag ?? "") === channel)
    .sort((a, b) => b.start.localeCompare(a.start));
  const [range, setRange] = useState("");
  const period = periods.find((p) => p.start === range);
  const chosen = events.filter(
    (e) => !period || (e.day >= period.start && e.day <= period.through),
  );
  const rows = Object.entries(positions)
    .map(([key, title]) => {
      const items = chosen.filter((r) => r.placement === key);
      const views = items.reduce((n, r) => n + r.views, 0);
      const clicks = items.reduce((n, r) => n + r.clicks, 0);
      return { key, title, views, clicks };
    })
    .filter((r) => r.views || r.clicks)
    .sort((a, b) => b.views - a.views);
  return (
    <section className={card} aria-label="Lesson performance">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Lesson performance</h2>
          <p className={label}>
            From Dec 30, 2026 · Pacific time · {channel || "All channels"} · Independent of the
            month above
          </p>
        </div>
        <select
          className={field}
          aria-label="Lesson reporting period"
          value={period?.start ?? ""}
          onChange={(e) => setRange(e.target.value)}
        >
          <option value="">All days since launch</option>
          {periods.map((p) => (
            <option key={p.start} value={p.start}>
              {p.start} to {p.through}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="font-semibold mb-2">On-site recommendations</h3>
          {rows.length ? (
            <table className="w-full text-right tabular-nums">
              <thead>
                <tr className={label}>
                  <th className="text-left">Placement</th>
                  <th>Views</th>
                  <th>Clicks</th>
                  <th>Rate</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-t">
                    <td className="text-left py-2">{r.title}</td>
                    <td>{r.views}</td>
                    <td>{r.clicks}</td>
                    <td>{percent(r.views ? r.clicks / r.views : null)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className={label}>
              {activity === null
                ? "Site activity unavailable."
                : "No placement events recorded for this selection."}
            </p>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="font-semibold mb-2">Weekly Amazon results · {channel || "US store"}</h3>
          {periods.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[26rem] text-right tabular-nums">
                <thead>
                  <tr className={label}>
                    <th className="text-left">Dates</th>
                    <th>Clicks</th>
                    <th>Ordered</th>
                    <th>Items/click</th>
                    <th>Commission</th>
                  </tr>
                </thead>
                <tbody>
                  {(period ? [period] : periods.slice(0, 6)).map((r) => (
                    <tr key={r.start} className="border-t">
                      <td className="text-left py-2">
                        {r.start} – {r.through.slice(5)}
                      </td>
                      <td>{r.clicks}</td>
                      <td>{r.ordered}</td>
                      <td>{percent(r.clicks ? r.ordered / r.clicks : null)}</td>
                      <td>{money(r.cents / 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={label}>
              Awaiting verified Amazon results for this selection. Missing reports stay blank.
            </p>
          )}
        </div>
      </div>
      <p className={label}>
        Site clicks are a subset of site activity below. Amazon reports separately by tracking ID
        and cannot identify the exact lesson that generated an order. The first Amazon review covers
        Dec 31 to Jan 3, then Monday to Sunday.
      </p>
      {!channel && (
        <details className="border-t pt-3">
          <summary className="cursor-pointer font-medium">
            December 1–30 · 95 other clicks and 852 on Dec 24
          </summary>
          <p className="mt-2">
            Amazon US reported 947 clicks, zero orders and $0.00 commission. On December 24, all 852
            clicks used the YouTube study ID. Both ECG titles had 248 clicks each and both paramedic
            volumes had 178 each. The paired counts suggest automated checks, but Amazon did not
            identify the visitors. These clicks predate the new placements.
          </p>
        </details>
      )}
    </section>
  );
}

export function AffiliateBoard({
  revision,
  start,
  activity,
}: {
  revision: number;
  start: Workspace;
  activity: Activity | null;
}) {
  const [editing, setEditing] = useState("");
  const [rev, setRev] = useState(revision),
    [data, setData] = useState(start),
    [tab, setTab] = useState("Performance"),
    [channel, setChannel] = useState(""),
    [month, setMonth] = useState(""),
    [message, say] = useState(""),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState<Product | null>(null),
    [needle, search] = useState(""),
    [links, check] = useState(""),
    [table, setTable] = useState(""),
    [csv, typeCsv] = useState("");

  const { reports } = data;
  const products = data.products.map((p) => ({ ...p, tags: currentTags(p.tags) }));
  const months = [
    ...new Set([
      ...reports.map((r) => r.month),
      ...(activity ?? []).map((r) => r.month),
      ...Object.keys(data.amazonStore ?? {}),
      ...Object.keys(data.royalties ?? {}),
    ]),
  ]
    .sort()
    .reverse();
  const selected = month || months[0] || new Date().toISOString().slice(0, 7);
  const preview = (() => {
    try {
      return table.trim() ? amazonPreview(table, selected) : null;
    } catch (e) {
      return e instanceof Error ? e : new Error("Check the table");
    }
  })();
  const rows = reports.filter((r) => !channel || channel === r.tag);
  const now = rows.filter((r) => r.month === selected);
  const measured = Object.values(sites)
    .flat()
    .filter((tag) => !tag.startsWith("direct-") && (!channel || channel === tag));
  const active = (activity ?? []).filter((a) => a.month === selected && measured.includes(a.tag));
  const reviews = placementReview(activity, measured, selected);
  const focus = reviews.find((r) => r.state !== "archive" && r.state !== "missing");
  const recorded = reviews.filter((r) => r.current && r.state !== "archive");
  const currentClicks = recorded.reduce((sum, r) => sum + (r.current?.clicks ?? 0), 0);
  const hasMeasurement = activity !== null && selected >= "2026-12";
  const royalties = data.royalties?.[selected];
  const headline = channel ? now : now.filter((row) => row.tag.startsWith("arq"));
  const monthly = data.amazonStore?.[selected];
  const filteredClicks =
    monthly?.filteredClicks?.filter((row) => !channel || row.tag === channel) ?? [];
  const store = !channel ? monthly : undefined;
  const summary = store ? [store] : headline;
  const t = totals(summary),
    id = channel || tags[0];
  async function save(payload: Workspace) {
    if (!workspace.safeParse(payload).success) {
      say("Check your entries. Each product needs a title, topic and unique 10-character ASIN.");
      return;
    }
    setBusy(true);
    say("Saving…");
    try {
      const result = await saveAffiliates({ revision: rev, payload });
      if (!result.ok) {
        say(result.error);
        return;
      }
      setData(payload);
      setRev(result.data);
      setDraft(null);
      typeCsv("");
      setTable("");
      say("Saved to HQ.");
    } catch {
      say("Could not confirm the save. Reload before trying again.");
    } finally {
      setBusy(false);
    }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      say("Copied.");
    } catch {
      say("Clipboard blocked. Select the text to copy it.");
    }
  }
  function merge(add: Report[]) {
    const byKey = new Map(reports.map((r) => [key(r), r]));
    const n = add.filter((r) => byKey.has(key(r))).length;
    if (n && !confirm("Replace " + n + " existing monthly record(s) with these totals?")) return;
    add.forEach((r) => byKey.set(key(r), r));
    setMonth(add[0].month);
    void save({ ...data, reports: [...byKey.values()] });
  }
  function parse(value: string) {
    try {
      merge(parseCsv(value));
    } catch (e) {
      say(e instanceof Error ? e.message : "Invalid import");
    }
  }
  const filter = (
    <select
      aria-label="Channel"
      className={field}
      value={channel}
      onChange={(e) => setChannel(e.target.value)}
    >
      <option value="">All channels</option>
      {tags.map((k) => (
        <option value={k} key={k}>
          {channels[k]}
        </option>
      ))}
    </select>
  );
  return (
    <div className="hq-page space-y-5 py-4 text-sm [overflow-wrap:anywhere] sm:py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={label}>AMAZON ASSOCIATES　/　US</p>
          <h1 className="text-3xl font-semibold tracking-tight">Affiliates</h1>
        </div>
        <div className="flex min-w-0 flex-wrap gap-2">
          {filter}
          <a
            className={btn}
            href="https://affiliate-program.amazon.com/reporting?view=products"
            target="_blank"
            rel="noopener"
          >
            Amazon reports ↗
          </a>
        </div>
      </header>
      <div className="flex flex-wrap gap-2 border-b pb-3">
        {["Performance", "Catalog", "Channels", "Link check", "Resource drafts"].map((n) => (
          <button
            key={n}
            aria-pressed={tab === n}
            className={tab === n ? primary : btn}
            onClick={() => {
              setTab(n);
              say("");
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <div
        role="status"
        className={message ? "sticky top-24 z-10 rounded-md border bg-card p-3 shadow-sm" : ""}
      >
        {message}
      </div>
      {rev < revision && <p>Another session saved changes. Refresh before editing.</p>}
      {tab === "Performance" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label>
              Reporting month　
              <input
                className={field}
                value={selected}
                type="month"
                onChange={(e) => setMonth(e.target.value)}
              />
            </label>
            <span className={label}>
              {now.length} of {channel ? 1 : tags.length} IDs reported
              {!channel && (
                <>
                  {" "}
                  · {now.filter((r) => r.tag.startsWith("arq")).length} of{" "}
                  {tags.filter((tag) => tag.startsWith("arq")).length} current IDs
                </>
              )}{" "}
              ·{" "}
              {channel
                ? "Selected ID only"
                : store
                  ? "All US tracking IDs"
                  : "Cards show reported current IDs only"}
            </span>
          </div>

          {store && (
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">
                Amazon US · {selected}-01 through {store.through}
              </h2>
              <p className={label}>
                Includes direct YouTube links and historical IDs. Items per click measures ordered
                items divided by Amazon clicks. Commissions exclude book royalties. Site clicks and
                individual ID breakdowns below are separate and never added to this total.
                {headline.length === 0 && " Complete ID results are unavailable for this month."}
              </p>
            </div>
          )}
          {monthly && filteredClicks.length > 0 && (
            <div className="rounded-lg border p-3 text-sm space-y-1">
              {filteredClicks.map((row) => (
                <p key={row.tag}>
                  <strong>
                    {channels[row.tag]} · {row.clicks} Amazon clicks
                  </strong>{" "}
                  in the filtered daily report through {monthly.through}.
                  {row.tableClicks !== undefined &&
                    row.tableClicks !== row.clicks &&
                    " Amazon’s ID table shows " +
                      row.tableClicks +
                      " for the same period. These counts overlap."}
                </p>
              ))}
              <p className={label}>
                Only clicks were available by ID at this refresh. Dashes indicate missing data.
                {selected === "2026-12" &&
                  filteredClicks.some((r) => r.tag === "arqstudyyt-20") &&
                  " On December 24, the YouTube study ID accounted for 852 clicks. Both ECG titles received 248 each and both paramedic volumes received 178 each. HQ logged a YouTube link migration that day. Metricool recorded 593 video views, between 553 on December 23 and 662 on December 25. Repeated automated link checks could explain this pattern. Amazon does not identify the source of each request. Excluding that day, December 1–30 had 95 store clicks and no orders."}
              </p>
            </div>
          )}
          {!channel && !store && (
            <p className={label}>
              {headline.length === 0 && "Current Amazon results are unavailable for this month. "}
              Historical IDs stay in the channel breakdown below. Amazon may count direct video
              links that never reach a study page. Review daily spikes in Amazon before comparing
              clicks with on-site activity.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              ["Commission", money(t.cents / 100)],
              ["Amazon clicks", t.clicks],
              ["Ordered / shipped", t.ordered + " / " + t.shipped],
              [
                "Items per click",
                t.conversion === null ? "—" : (t.conversion * 100).toFixed(1) + "%",
              ],
              ["Earnings per click", t.epc === null ? "—" : "$" + t.epc.toFixed(3)],
            ].map(([k, v]) => (
              <div
                key={k}
                className="rounded-xl border bg-card p-3 last:col-span-2 sm:p-4 lg:last:col-auto"
              >
                <div className={label}>{k}</div>
                <strong className="mt-2 block text-xl tabular-nums sm:text-2xl">
                  {summary.length
                    ? v
                    : k === "Amazon clicks"
                      ? (filteredClicks[0]?.clicks ?? "—")
                      : "—"}
                </strong>
              </div>
            ))}
          </div>
          <LessonReview
            key={channel}
            channel={channel}
            activity={activity}
            weeks={data.amazonWeeks}
          />
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] min-[112rem]:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))]">
            <section className={card + " lg:col-span-2 min-[112rem]:col-span-1"}>
              <div className="flex flex-wrap justify-between gap-2">
                <h2 className="text-lg font-semibold">From study page to Amazon</h2>
                {hasMeasurement && !!recorded.length && (
                  <span className={label}>
                    {currentClicks.toLocaleString("en-US")} recorded site clicks on current IDs
                    {!channel && " · Monthly goal of 100 clicks and 3 ordered items"}
                  </span>
                )}
              </div>
              {!measured.length ? (
                <p>Direct off-site links have Amazon reporting only.</p>
              ) : !hasMeasurement ? (
                <p>
                  {activity === null
                    ? "Site counts unavailable. Reload to retry."
                    : "Website measurement began December 16, 2026."}
                </p>
              ) : (
                <>
                  {focus?.current ? (
                    <div className="space-y-2 rounded-xl bg-muted p-4">
                      <h3 className="font-semibold">
                        {focus.state === "gathering" ? "Next checkpoint" : "Placement review"} ·{" "}
                        {channels[focus.tag]}
                      </h3>
                      <p>
                        {focus.current.clicks} clicks on {focus.current.views} product views (
                        {percent(focus.current.rate)}). {recommendation(focus)}
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <a
                          className="font-medium text-primary underline"
                          href={placements[focus.tag]}
                          target="_blank"
                          rel="noopener"
                        >
                          Open placement ↗
                        </a>
                        <button
                          type="button"
                          className={btn}
                          onClick={() => {
                            setChannel(focus.tag);
                            setTab("Link check");
                            say("");
                          }}
                        >
                          Check links for {focus.tag}
                        </button>
                      </div>
                    </div>
                  ) : reviews.some((r) => r.state === "missing") ? (
                    <p className="rounded-xl bg-muted p-3">
                      No current placement has view data for this selection. Check the month and
                      site tracking before changing a placement.
                    </p>
                  ) : null}
                  <p className={label}>
                    Review current IDs at {reviewViews} monthly product views. Zero clicks appear
                    first, then lower click rates versus the previous month if both reached the
                    checkpoint. These signals guide a review. Months may be partial.
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[46rem] text-right text-sm tabular-nums">
                      <thead>
                        <tr className={label}>
                          <th className="min-w-40 text-left">Placement</th>
                          {[
                            "Product views",
                            "User clicks",
                            "Click rate",
                            "Amazon clicks",
                            "Ordered",
                            "Shipped",
                            "Commission",
                          ].map((h) => (
                            <th className="whitespace-nowrap px-2 py-3" key={h}>
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {reviews.map(({ tag, current, state }) => {
                          const r = now.find((r) => r.tag === tag);
                          return (
                            <tr className="border-t" key={tag}>
                              <th className="text-left py-3 font-medium">
                                {state !== "archive" ? (
                                  <a
                                    className="text-primary underline underline-offset-2"
                                    href={placements[tag]}
                                    target="_blank"
                                    rel="noopener"
                                  >
                                    {channels[tag]} ↗
                                  </a>
                                ) : (
                                  channels[tag]
                                )}
                                <div className={label}>{tag}</div>
                              </th>
                              <td className="px-2">{current?.views ?? "—"}</td>
                              <td className="px-2 font-bold">{current?.clicks ?? "—"}</td>
                              <td className="px-2">
                                {percent(current?.rate ?? null)}
                                {state !== "archive" && (
                                  <div
                                    className={
                                      "whitespace-nowrap text-xs font-medium " +
                                      (state === "zero" || state === "decline"
                                        ? "text-warn"
                                        : "text-muted-foreground")
                                    }
                                  >
                                    {reviewLabel[state]}
                                  </div>
                                )}
                              </td>
                              {[
                                r?.clicks ??
                                  filteredClicks.find((item) => item.tag === tag)?.clicks,
                                r?.ordered,
                                r?.shipped,
                                r ? money(r.cents / 100) : null,
                              ].map((v, i) => (
                                <td key={i} className="px-2">
                                  {v ?? "—"}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {!!active.length && (
                    <details>
                      <summary className="cursor-pointer text-sm font-medium">
                        Product activity · {active.length} placements
                      </summary>
                      {[...active]
                        .sort((a, b) => b.clicks - a.clicks || b.views - a.views)
                        .map((a) => (
                          <div
                            className="flex flex-wrap justify-between gap-2 border-t py-2 text-sm"
                            key={a.tag + a.asin}
                          >
                            <span>
                              {products.find((p) => p.asin === a.asin)?.title ?? a.asin} · {a.tag}
                            </span>
                            <b>
                              {a.views} views · {a.clicks} clicks
                            </b>
                          </div>
                        ))}
                    </details>
                  )}
                  <p className={label}>
                    Site counts began Dec 16, 2026, Pacific time. A view requires half the link on
                    screen for a second or a click. User clicks are visible browser activations with
                    rapid repeats filtered. Counts can miss private visits or include automation.
                    They do not identify unique people. YouTube counts start on the study page.
                  </p>
                </>
              )}
              <p className={label}>
                Amazon totals come from your monthly entries. A dash means unavailable. Orders may
                include other items. Compare by tracking ID and month only. Individual purchases
                cannot be linked to visitors.
              </p>
              {selected === "2026-12" && (!channel || channel === "theresuscitat-20") && (
                <p className={label}>
                  The Dec 1–15 starting report attributed 678 clicks to the original ID. Ten
                  additional clicks categorized as Other are excluded. Replace the initial entry
                  with the final monthly total when available.
                </p>
              )}
            </section>
            <section className={card}>
              <h2 className="text-lg font-semibold">Channel performance</h2>
              {!channel && (
                <form
                  key={selected}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const val = String(new FormData(e.currentTarget).get("kdp") ?? "");
                    const next = { ...data.royalties };
                    if (val === "") delete next[selected];
                    else next[selected] = Math.round(Number(val) * 100);
                    void save({ ...data, royalties: next });
                  }}
                  className="space-y-2 rounded-lg border p-3"
                >
                  <label className="flex flex-wrap items-center justify-between gap-2">
                    KDP royalties · {selected} (USD)
                    <input
                      type="number"
                      name="kdp"
                      step=".01"
                      placeholder="Unreported"
                      className={field + " w-36"}
                      defaultValue={royalties === undefined ? "" : (royalties / 100).toFixed(2)}
                    />
                  </label>
                  <p className={label}>
                    All books, entered separately from affiliate commissions. No attribution to
                    individual links.
                  </p>
                  <button className={btn} disabled={busy}>
                    Save royalties
                  </button>
                </form>
              )}
              {!now.length && (
                <p>
                  No totals for this selection. Enter monthly totals by tracking ID or paste rows
                  from the HQ template. Unreported months stay blank.
                </p>
              )}
              {now
                .sort((a, b) => b.cents - a.cents)
                .map((r) => (
                  <div key={key(r)} className="flex flex-wrap justify-between border-t pt-3">
                    <div>
                      <b>{channels[r.tag]}</b>
                      <div className={label}>
                        {r.clicks} clicks · {r.ordered} ordered · {r.shipped} shipped
                      </div>
                    </div>
                    <b>{money(r.cents / 100)}</b>
                  </div>
                ))}
              <h3 className="font-semibold">Monthly commissions</h3>
              {months.map((m) => {
                const mr = rows.filter((r) => r.month === m);
                return mr.length ? (
                  <button
                    key={m}
                    onClick={() => setMonth(m)}
                    className="flex w-full justify-between gap-1 border-b pb-2 hover:text-primary"
                  >
                    <span>{m}</span>
                    <span>{mr.length} IDs</span>
                    <b>{money(totals(mr).cents / 100)}</b>
                  </button>
                ) : null;
              })}
              <div className="rounded-lg bg-muted p-4">
                <p className={label}>HISTORICAL STORE TOTAL · NOV 16 – DEC 15, 2026</p>
                <p className="my-2 font-semibold">701 clicks　 /　 0 orders　 /　 $0.00</p>
                <p>
                  588 clicks occurred on Dec 11. This rolling period is excluded from monthly
                  comparisons.
                </p>
              </div>
            </section>
            <section className={card}>
              <h2 className="text-lg font-semibold">Record a month</h2>
              <p className={label}>
                Use the US Commissions report grouped by Tracking ID. Enter full month totals,
                including any adjustments.
              </p>
              <form
                key={selected + id + rev}
                className="grid grid-cols-2 gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  parse(
                    csvHeader +
                      "\n" +
                      [
                        selected,
                        id,
                        ...["clicks", "ordered", "shipped", "commission"].map((k) => f.get(k)),
                      ].join(","),
                  );
                }}
              >
                <select
                  className={field + " col-span-2"}
                  value={id}
                  aria-label="Tracking ID"
                  onChange={(e) => setChannel(e.target.value)}
                >
                  {tags.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                {["clicks", "ordered", "shipped", "commission"].map((k, i) => {
                  const row = now.find((r) => r.tag === id);
                  return (
                    <label key={k} className="capitalize">
                      {k}
                      {i === 3 ? " (USD)" : ""}
                      <input
                        type="number"
                        required
                        min={i === 3 ? undefined : 0}
                        step={i === 3 ? ".01" : "1"}
                        className={field + " mt-1 w-full"}
                        name={k}
                        defaultValue={
                          row
                            ? [row.clicks, row.ordered, row.shipped, row.cents / 100][i]
                            : undefined
                        }
                      />
                    </label>
                  );
                })}
                <button disabled={busy} className={primary + " col-span-2"}>
                  Save {selected}
                </button>
              </form>
              <details className="space-y-3">
                <summary className="cursor-pointer font-medium">
                  Paste an Amazon Tracking ID table
                </summary>
                <p className={label}>
                  Set Amazon to the full month shown here ({selected}), select US Commissions and
                  group by Tracking ID. Copy the table from Tracking ID through Bonus, including
                  headers. Check each page. Use Total Earnings in USD. Hidden totals and Other stay
                  out of the import.
                </p>
                <textarea
                  className={field + " w-full font-mono"}
                  aria-label="Amazon tracking table"
                  rows={4}
                  maxLength={200000}
                  value={table}
                  onChange={(e) => setTable(e.target.value)}
                />
                {preview instanceof Error ? (
                  <p role="alert">{preview.message}</p>
                ) : (
                  preview && (
                    <>
                      <p className="font-medium">
                        Review {selected} · {preview.rows.length} complete IDs
                      </p>
                      {preview.skipped.map((msg, i) => (
                        <p key={i} className={label}>
                          Skipped {msg}
                        </p>
                      ))}
                      {preview.rows.map((r) => (
                        <p key={r.tag}>
                          {r.tag} · {r.clicks} clicks · {r.ordered} ordered · {r.shipped} shipped ·{" "}
                          {money(r.cents / 100)}
                        </p>
                      ))}
                      <button
                        disabled={busy || !preview.rows.length}
                        className={primary}
                        onClick={() => merge(preview.rows)}
                      >
                        Save complete rows for {selected}
                      </button>
                    </>
                  )
                )}
              </details>
              <details>
                <summary className="cursor-pointer font-medium">
                  Import or export monthly rows
                </summary>
                <p className={label + " mt-3"}>
                  Paste comma-separated HQ rows with the header. Use YYYY-MM and USD without a
                  dollar sign. Do not include customer data.
                </p>
                <textarea
                  className={field + " my-2 w-full font-mono"}
                  aria-label="CSV import"
                  rows={5}
                  value={csv}
                  placeholder={csvHeader}
                  onChange={(e) => typeCsv(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy || !csv} className={btn} onClick={() => parse(csv)}>
                    Import
                  </button>
                  <button
                    className={btn}
                    onClick={() =>
                      download(
                        csvHeader +
                          "\n" +
                          reports
                            .map((r) =>
                              [
                                r.month,
                                r.tag,
                                r.clicks,
                                r.ordered,
                                r.shipped,
                                (r.cents / 100).toFixed(2),
                              ].join(","),
                            )
                            .join("\n"),
                      )
                    }
                  >
                    Export all / template
                  </button>
                </div>
              </details>
            </section>
          </div>
        </>
      )}
      {tab === "Resource drafts" && (
        <section className={card}>
          <h2 className="text-lg font-semibold">Resource drafts</h2>
          <p>
            Private copy for review. Copying text does not publish it or insert a paid link. Verify
            equipment, register the publishing URL and add disclosures before any paid
            recommendation.
          </p>
          {channel && !drafts.some(([t]) => channel === t) && (
            <button className={btn} onClick={() => setChannel("")}>
              No drafts for this channel · Show all
            </button>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] gap-4">
            {drafts
              .filter(([t]) => !channel || channel === t)
              .map(([t, title, body, note]) => (
                <article
                  key={title}
                  className="flex flex-col items-start gap-3 rounded-xl border p-4"
                >
                  <span className={label}>
                    {channels[t]} · {t}
                  </span>
                  <h3 className="text-base font-semibold">{title}</h3>
                  <p className="leading-relaxed">{body}</p>
                  <p className={label}>{note}</p>
                  <button className={btn + " mt-auto"} onClick={() => copy(title + "\n\n" + body)}>
                    Copy draft
                  </button>
                </article>
              ))}
          </div>
        </section>
      )}
      {tab === "Channels" && (
        <section className={card}>
          <h2 className="text-lg font-semibold">Tracking IDs</h2>
          <p>
            Use general IDs here. Dedicated book IDs are reserved for their assigned placements.
            Historical IDs remain available for reporting only.
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,30rem),1fr))] gap-x-6 gap-y-3">
            {tags
              .filter((k) => !channel || channel === k)
              .map((k) => (
                <div
                  key={k}
                  className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"
                >
                  <div>
                    <b>{channels[k]}</b>
                    <p className={label}>
                      {placements[k] ? (
                        <a
                          className="underline"
                          href={placements[k]}
                          target="_blank"
                          rel="noopener"
                        >
                          View public placement ↗
                        </a>
                      ) : k === "resusecgvideo-20" ? (
                        <span className="flex flex-wrap gap-3">
                          {pilotVideos.map(([name, video]) => (
                            <a
                              key={video}
                              className="underline"
                              href={"https://youtu.be/" + video}
                              target="_blank"
                              rel="noopener"
                            >
                              {name} ↗
                            </a>
                          ))}
                        </span>
                      ) : k === "theresuscitat-20" ? (
                        "Legacy traffic"
                      ) : (
                        "Reserved · no rollout confirmed"
                      )}
                    </p>
                  </div>
                  <button disabled={!k.startsWith("arq")} className={btn} onClick={() => copy(k)}>
                    {k} · {k.startsWith("arq") ? "Copy" : "Archive"}
                  </button>
                </div>
              ))}
          </div>
        </section>
      )}
      {tab === "Catalog" && (
        <section className={card}>
          <div className="flex flex-wrap justify-between gap-3">
            <input
              type="search"
              aria-label="Search products"
              placeholder="Title, topic or ASIN"
              className={field}
              value={needle}
              onChange={(e) => search(e.target.value)}
            />
            <button
              className={primary}
              onClick={() => {
                setEditing("");
                setDraft({ ...empty, tags: channel ? [channel] : [] });
              }}
            >
              Add product
            </button>
          </div>
          <p className={label}>
            Catalog edits affect this private planning tool. Public websites are updated separately.
            Retiring a product disables link generation.
          </p>
          {draft && (
            <form
              className="space-y-3 rounded-xl bg-muted p-4"
              onSubmit={(e) => {
                e.preventDefault();
                void save({
                  ...data,
                  products: [draft, ...data.products.filter((p) => p.asin !== editing)],
                });
              }}
            >
              <div className="grid gap-3 md:grid-cols-3">
                {(["title", "topic", "asin"] as const).map((k) => (
                  <label key={k} className="capitalize">
                    {k}
                    <input
                      className={field + " mt-1 w-full"}
                      required
                      value={draft[k]}
                      readOnly={k === "asin" && !!editing}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          [k]: k === "asin" ? e.target.value.toUpperCase() : e.target.value,
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-2">
                {tags.map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={draft.tags.includes(k)}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          tags: e.target.checked
                            ? [...draft.tags, k]
                            : draft.tags.filter((t) => t !== k),
                        })
                      }
                    />{" "}
                    {channels[k]}
                  </label>
                ))}
              </div>
              <label className="block">
                <input
                  type="checkbox"
                  checked={draft.retired}
                  onChange={(e) => setDraft({ ...draft, retired: e.target.checked })}
                />{" "}
                Retired
              </label>
              <button disabled={busy} className={primary}>
                Save product
              </button>{" "}
              <button className={btn} type="button" onClick={() => setDraft(null)}>
                Cancel
              </button>
            </form>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,32rem),1fr))] gap-x-6 gap-y-4">
            {products
              .filter(
                (p) =>
                  (!channel || p.tags.includes(channel)) &&
                  [p.title, p.topic, p.asin].join(" ").toLowerCase().includes(needle.toLowerCase()),
              )
              .map((p) => (
                <div key={p.asin} className="border-t pt-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <b>
                        {p.retired ? "Retired · " : ""}
                        {p.title}
                      </b>
                      <p className={label}>
                        {p.topic} · {p.asin}
                      </p>
                    </div>
                    <button
                      className={btn + " shrink-0"}
                      onClick={() => {
                        setEditing(p.asin);
                        setDraft(p);
                        window.scrollTo(0, 0);
                      }}
                    >
                      Edit
                    </button>
                  </div>
                  {!p.retired && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {p.tags
                        .filter((t) => t.startsWith("arq") && (!channel || channel === t))
                        .map((t) => (
                          <button
                            className={btn}
                            key={t}
                            title={link(p.asin, t)}
                            onClick={() => copy(link(p.asin, t))}
                          >
                            Copy link · {channels[t]}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              ))}
          </div>
        </section>
      )}
      {tab === "Link check" && (
        <section className={card}>
          <h2 className="text-lg font-semibold">Check a placement</h2>
          <p>
            Paste direct Amazon links, one per line. This checks format, tracking and catalog fit
            without visiting Amazon. Product availability requires manual review.
          </p>
          <select
            className={field}
            value={id}
            aria-label="Expected tracking ID"
            onChange={(e) => setChannel(e.target.value)}
          >
            {tags.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <textarea
            className={field + " block w-full"}
            rows={5}
            maxLength={32000}
            value={links}
            aria-label="Links to check"
            onChange={(e) => check(e.target.value)}
          />
          {links
            .split("\n")
            .filter((x) => x.trim())
            .map((l, i) => (
              <p key={i}>
                {i + 1}. {audit(l, id, products)}
              </p>
            ))}
          <div className="rounded-lg bg-muted p-4">
            <b>Disclosure</b>
            <p className="my-2">{disclosure}</p>
            <button className={btn} onClick={() => copy(disclosure)}>
              Copy disclosure
            </button>
            <p className="mt-3">
              Identify your own books. Label paid links nearby, disclose endorsements in the video,
              and offer free practice first.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
