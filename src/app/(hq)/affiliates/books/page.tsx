import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isOwner } from "@/lib/auth";
import { bookSales } from "@/lib/hq";
import catalog from "@/lib/book-routes.json";
import { positions } from "@/lib/affiliate-events";
import { z } from "zod";
export const dynamic = "force-dynamic";
const path = "/affiliates/books";

async function save(data: FormData) {
  "use server";
  if (!(await isOwner())) redirect("/login");
  try {
    const csv = String(data.get("items") ?? "").trim();
    if (!csv || csv.length > 90000) throw Error();
    const rows = csv.split(/\r?\n/).map((line) => {
      const cols = line.split(",").map((c) => c.trim());
      if (data.get("source") === "lulu") {
        const [day, id, units] = cols;
        const asin = "LUL" + (id ?? "").toUpperCase();
        if (
          cols.length !== 3 ||
          !z.iso.date().safeParse(day).success ||
          day < "2027-01-01" ||
          !catalog.routes.some((r) => r.tag === "ap-lulu-sales" && r.skus.includes(asin)) ||
          !/^\d{1,6}$/.test(units)
        )
          throw Error();
        return {
          day,
          tag: "ap-lulu-sales",
          asin,
          ordered: Number(units),
          shipped: null,
          returned: null,
          cents: null,
        };
      }
      const [day, tag, asin] = cols;
      if (
        cols.length !== 7 ||
        !z.iso.date().safeParse(day).success ||
        !catalog.routes.some(
          (r) =>
            r.tag === tag &&
            tag.startsWith("arq") &&
            !asin.startsWith("LUL") &&
            r.skus.includes(asin),
        )
      )
        throw Error();
      const [ordered, shipped, returned, cents] = cols.slice(3).map((v, i) => {
        if (!v) return null;
        if (!/^-?\d{1,8}$/.test(v) || (i < 3 && +v < 0)) throw Error();
        return Number(v);
      });
      if ([ordered, shipped, returned, cents].every((v) => v === null)) throw Error();
      return { day, tag, asin, ordered, shipped, returned, cents };
    });
    if (
      rows.length > 1000 ||
      new Set(rows.map((x) => [x.day, x.tag, x.asin].join("/"))).size !== rows.length
    )
      throw Error();
    await bookSales(rows);
  } catch {
    redirect(path + "?import=check");
  }
  revalidatePath(path);
  redirect(path + "?import=saved");
}

const titles: Record<string, string> = catalog.titles;
const labels: Record<string, string> = positions;
const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n / 100);
const control = "rounded-md border bg-transparent px-3 py-2 text-sm";
export default async function Books({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (!(await isOwner())) redirect("/login");
  const [q, raw] = await Promise.all([searchParams, bookSales().catch(() => null)]);
  if (!raw) return <main className="p-8">Book data unavailable. Reload to retry.</main>;
  const rows = raw
    .map((r) => {
      const route = catalog.routes.find((t) => t.tag === r.tag && t.placement === r.placement);
      const site =
        route?.site ?? catalog.sites[r.tag.includes("nremt") ? 0 : r.tag.includes("ecg") ? 1 : 2];
      return {
        ...r,
        site,
        eligible: !!route && !r.tag.startsWith("direct") && !r.asin.startsWith("LUL"),
      };
    })
    .filter(
      (r) =>
        (q.series !== "atlas" || r.tag.startsWith("ap-")) &&
        (!q.site || r.site === q.site) &&
        (!q.book || r.asin === q.book) &&
        (!q.slot || r.placement === q.slot) &&
        (!q.from || r.day >= q.from) &&
        (!q.to || r.day <= q.to),
    );
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = [row.site, row.tag, row.placement, row.asin].join("/");
    const group = grouped.get(key) ?? [];
    group.push(row);
    grouped.set(key, group);
  }
  function sum(
    g: typeof rows,
    k: "views" | "clicks" | "ordered" | "shipped" | "returned" | "cents",
  ) {
    return g.reduce((n, row) => n + (row[k] ?? 0), 0);
  }
  const results = Array.from(grouped.values()).sort(
    (a, b) => sum(b, "clicks") - sum(a, "clicks") || sum(b, "views") - sum(a, "views"),
  );
  function reported(g: typeof rows, k: "ordered" | "shipped" | "returned" | "cents") {
    if (!g.some((r) => r[k] !== null)) return g.some((r) => r.eligible) ? "—" : "N/A";
    const n = sum(g, k);
    return (
      (k === "cents" ? usd(n) : String(n)) + (g.some((r) => r.eligible && r[k] === null) ? "*" : "")
    );
  }
  return (
    <main className="mx-auto max-w-[1500px] space-y-6 p-5 md:p-8">
      <a href="/affiliates" className="text-sm underline">
        ← Affiliates
      </a>
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Book performance</h1>
        <p className="mt-2 text-sm">
          Daily site activity from December 25, 2026, Pacific time. The December 24 spike is
          excluded. Shared IDs retain their original detail where available.
        </p>
      </header>
      <div className="rounded-lg border p-4 space-y-2">
        <a href={path + "?series=atlas"} className="font-semibold underline">
          A&amp;P Coloring Atlas · 12 paperbacks →
        </a>
        <p className="text-sm">
          Placement records the route to the gallery. Clicks count selections of Buy on Lulu. Lulu
          reports sales by project, separately from these clicks. A dash means no sales report has
          been imported.
        </p>
        {q.series === "atlas" && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead>
                <tr>
                  <th className="text-left">A&amp;P workbook</th>
                  <th>Views</th>
                  <th>Lulu clicks</th>
                  <th>Units reported</th>
                </tr>
              </thead>
              <tbody>
                {catalog.routes
                  .find((r) => r.tag === "ap-lulu-sales")
                  ?.skus.filter((id) => !q.book || id === q.book)
                  .map((id) => {
                    const g = rows.filter((r) => r.asin === id),
                      orders = g.filter((r) => r.tag === "ap-lulu-sales");
                    return (
                      <tr key={id} className="border-t">
                        <td className="text-left py-2">
                          <a className="underline" href={path + "?series=atlas&book=" + id}>
                            {titles[id]}
                          </a>
                        </td>
                        <td>{sum(g, "views")}</td>
                        <td>{sum(g, "clicks")}</td>
                        <td>
                          {orders.length ? sum(orders, "ordered") : q.site || q.slot ? "N/A" : "—"}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <form className="flex flex-wrap items-end gap-3">
        {q.series === "atlas" && <input type="hidden" name="series" value="atlas" />}
        {(
          [
            ["site", "Site", catalog.sites.map((s) => [s, s])],
            ["book", "Book and edition", Object.entries(titles)],
            ["slot", "Placement", Object.entries({ ...labels, unassigned: "Unassigned" })],
          ] as [string, string, string[][]][]
        ).map(([name, title, values]) => (
          <label key={name} className="grid max-w-full gap-1 text-xs">
            {title}
            <select name={name} defaultValue={q[name]} className={control + " max-w-full min-w-0"}>
              <option value="">All</option>
              {values.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ))}
        {["from", "to"].map((name) => (
          <label key={name} className="grid gap-1 text-xs capitalize">
            {name}
            <input
              type="date"
              min="2026-12-25"
              defaultValue={q[name]}
              name={name}
              className={control}
            />
          </label>
        ))}
        <button className={control + " font-semibold"}>Apply</button>
        <a className="p-2 text-sm underline" href={path}>
          Reset
        </a>
      </form>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Link views", sum(rows, "views")],
          ["Outbound clicks", sum(rows, "clicks")],
          ["Reported units ordered", reported(rows, "ordered")],
          ["Reported commissions", reported(rows, "cents")],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border p-4">
            <div className="text-xs">{k}</div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-right text-sm tabular-nums">
          <thead>
            <tr>
              {[
                "Book and edition",
                "Site and placement",
                "Views",
                "Clicks",
                "CTR",
                "Ordered",
                "Shipped",
                "Returned",
                "Commission",
              ].map((h, i) => (
                <th className={"p-3 " + (i < 2 ? "text-left" : "")} key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((g) => {
              const r = g[0],
                v = sum(g, "views"),
                c = sum(g, "clicks");
              return (
                <tr className="border-t" key={[r.tag, r.placement, r.asin].join("/")}>
                  <td className="min-w-48 p-3 text-left">
                    {titles[r.asin] ?? r.asin}
                    <div className="text-xs opacity-70">{r.asin}</div>
                  </td>
                  <td className="p-3 text-left">
                    {labels[r.placement] ?? "Unassigned"}
                    <div className="text-xs opacity-70">
                      {r.site} · {r.asin.startsWith("LUL") ? "Lulu" : r.tag}
                    </div>
                  </td>
                  <td className="p-3">{v}</td>
                  <td className="p-3">{c}</td>
                  <td className="p-3">{v ? ((100 * c) / v).toFixed(1) + "%" : "—"}</td>
                  {(["ordered", "shipped", "returned", "cents"] as const).map((k) => (
                    <td className="p-3" key={k}>
                      {reported(g, k)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!results.length && <p className="p-4">No activity for these filters.</p>}
      </div>
      <div className="space-y-2 text-sm">
        <p>
          Clicks count outbound actions. Amazon reports units by purchased ASIN and placement ID. A
          shopper can buy a different title. KDP royalties are separate.
        </p>
        <p>
          — means no report yet. N/A means that metric cannot be attributed to this route. Lulu
          totals appear under Unattributed sales. An asterisk marks a reported subtotal with other
          activity still unreported. Zero requires an explicit report.
        </p>
        <p>
          Latest import in this selection ·{" "}
          {rows
            .map((r) => r.updated_at ?? "")
            .sort()
            .pop()
            ?.slice(0, 10) || "None"}
        </p>
      </div>
      {q.import && (
        <p role="status">
          {q.import === "saved"
            ? "Import saved."
            : "Check the dates, IDs, units and cents. Use one row per day, ID and ASIN."}
        </p>
      )}
      <details className="rounded-lg border p-4">
        <summary className="cursor-pointer font-medium">
          Lulu · Import verified A&amp;P units
        </summary>
        <form action={save} className="grid gap-3 text-sm mt-4">
          <input type="hidden" name="source" value="lulu" />
          <p>
            Use the Lulu Sales &amp; Payments report. Sum purchased units by report date and
            project. Enter one row per day and title. Reimporting replaces the daily total. Leave
            unreported dates out.
          </p>
          <label>
            YYYY-MM-DD,project ID,units sold (no header)
            <textarea
              name="items"
              required
              maxLength={90000}
              rows={4}
              className={control + " mt-2 w-full font-mono"}
            />
          </label>
          <button className={control + " w-fit"}>Save confirmed Lulu sales</button>
          {catalog.routes
            .find((r) => r.tag === "ap-lulu-sales")
            ?.skus.map((id) => (
              <span key={id}>
                {id.slice(3).toLowerCase()} · {titles[id]}
              </span>
            ))}
        </form>
      </details>
      <details className="rounded-lg border p-4">
        <summary className="cursor-pointer font-medium">
          Amazon daily reports and tracking IDs
        </summary>
        <form action={save} className="mt-4 grid gap-3 text-sm">
          <p>
            Use verified Amazon Associates US daily totals from December 31 onward. Match the
            purchased book and ID. Leave unavailable numbers blank. Reimporting replaces only
            supplied fields. Exclude unrelated purchases, estimated payouts and customer
            information.
          </p>
          <label>
            CSV without headers, up to 1,000 rows
            <br />
            YYYY-MM-DD,tracking ID,ASIN,ordered,shipped,returned,commission in signed US cents
            <textarea
              className={control + " mt-2 w-full font-mono"}
              maxLength={90000}
              rows={4}
              name="items"
              required
            />
          </label>
          <button className={control + " w-fit"}>Save verified totals</button>
        </form>
        <ul className="mt-4 text-sm">
          {catalog.routes
            .filter((r) => r.tag.startsWith("arq"))
            .map((r) => (
              <li key={r.tag}>
                {r.tag} · {r.label} · {r.site}
              </li>
            ))}
        </ul>
      </details>
    </main>
  );
}
