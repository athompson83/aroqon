import type { z } from "zod";
import type { reach } from "@/lib/reach";
import { clicksByShow } from "@/lib/show-clicks";

export function ShowClicks({
  rows,
  end,
  days,
  live,
}: {
  rows: z.infer<typeof reach>["reports"];
  end: string;
  days: number;
  live: boolean;
}) {
  const data = clicksByShow(rows, end, days);
  const fmt = (n: number) => n.toLocaleString("en-US");
  const period = live ? "Today" : days === 1 ? "Yesterday" : "Last " + days + " complete days";
  return (
    <section
      id="show-clicks"
      aria-labelledby="podcast-title"
      className="scroll-mt-28 rounded-xl border bg-card p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="podcast-title" className="text-lg font-semibold">
          Podcast platform clicks
        </h3>
        <span className="text-sm text-muted-foreground">{period} · Eastern time</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Outbound clicks from The Resuscitationist. Each click counts, including repeat visits. These
        counts exclude player starts and channel subscriptions.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-right text-sm tabular-nums [&_td]:py-2 [&_th]:py-2 [&_th]:font-medium">
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="text-left">
                Destination
              </th>
              <th scope="col">Hotwash</th>
              <th scope="col">Handoff</th>
            </tr>
          </thead>
          <tbody>
            {data.series.map((r) => (
              <tr className="border-t hover:bg-muted/40" key={r.platform}>
                <th scope="row" className="text-left">
                  {r.name}
                </th>
                <td>{fmt(r.hotwash)}</td>
                <td>{fmt(r.handoff)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t font-semibold">
              <th scope="row" className="text-left">
                Total clicks
              </th>
              <td>{fmt(data.hotwash)}</td>
              <td>{fmt(data.handoff)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Tracking began December 20, 2026. Handoff counts begin with published episode links. Waiting
        rooms and channel links are excluded. Zero means no recorded clicks.
      </p>
    </section>
  );
}
