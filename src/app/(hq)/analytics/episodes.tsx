import type { z } from "zod";
import type { reach } from "@/lib/reach";
import { appleStatus, episodeReport } from "@/lib/episode-analytics";
import { epoch } from "@/lib/human";

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const note = "text-sm text-muted-foreground";
const services = ["Spotify", "Apple Podcasts", "Amazon Music", "Pocket Casts", "TuneIn", "YouTube"];
export function Episodes({
  rows,
  today,
  end,
  days,
  live,
}: {
  rows: z.infer<typeof reach>["reports"];
  today: string;
  end: string;
  days: number;
  live: boolean;
}) {
  const episodes = episodeReport(rows, today, end, days);
  const website = live ? "today" : days === 1 ? "yesterday" : "last " + days + " complete days";
  return (
    <section
      id="episodes"
      aria-labelledby="episode-title"
      className="scroll-mt-28 space-y-4 rounded-xl border bg-card p-5 shadow-sm"
    >
      <div>
        <h3 id="episode-title" className="text-xl font-semibold">
          Episode performance
        </h3>
        <p className={note}>
          Latest publisher reports by episode. Each source uses its own reporting window. Downloads
          can include automatic delivery and can overlap with plays.
        </p>
      </div>
      {["Hotwash", "Handoff"].map((name) => {
        const apple = appleStatus(rows, name, today);
        const items = episodes.filter((ep) => ep.name === name);
        return (
          <div key={name}>
            <div className="flex items-center justify-between gap-3 pb-2">
              <h4 className="text-lg font-semibold">{name}</h4>
              <span className={note}>
                {items.length} {items.length === 1 ? "episode" : "episodes"} reported
              </span>
            </div>
            {apple && (
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg bg-muted/40 px-3 py-2 text-sm">
                <span>
                  <a
                    className="font-medium underline underline-offset-2"
                    href="https://podcastsconnect.apple.com/analytics"
                  >
                    Apple Podcasts Connect
                  </a>{" "}
                  · {apple.text}
                </span>
                <span
                  className={
                    apple.stale ? "text-xs text-amber-600" : "text-xs text-muted-foreground"
                  }
                >
                  Checked {apple.day}
                  {apple.stale ? " · Needs refresh" : ""}
                </span>
              </div>
            )}
            {!items.length && (
              <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">
                Awaiting the first published episode report.
              </p>
            )}
            {items.map((ep, i) => {
              const readings = [...ep.readings.values()].sort(
                (a, b) =>
                  Number(b.platform === "beehiiv") - Number(a.platform === "beehiiv") ||
                  a.platform.localeCompare(b.platform) ||
                  b.day.localeCompare(a.day),
              );
              const absent = services.filter(
                (s) =>
                  !readings.some(
                    (r) =>
                      r.platform === s ||
                      (s === "Amazon Music" && r.platform === "Amazon Music + Audible"),
                  ),
              );
              return (
                <details key={ep.code} open={i === 0} className="border-t py-2">
                  <summary className="cursor-pointer py-1 font-medium">
                    <span className="mr-2 text-sm font-semibold text-teal-600">{ep.code}</span>
                    {ep.title}
                  </summary>
                  <p className={note}>Published {ep.published}</p>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-sm tabular-nums [&_th]:py-2 [&_td]:py-2 [&_td]:pr-4 [&_th]:pr-4">
                      <thead className="text-muted-foreground">
                        <tr>
                          <th>Source</th>
                          <th>Period</th>
                          <th>Reported activity</th>
                          <th>Checked</th>
                        </tr>
                      </thead>
                      <tbody>
                        {readings.map((r) => (
                          <tr key={r.platform + r.period + r.day} className="border-t align-top">
                            <th scope="row" className="font-medium">
                              {r.platform}
                            </th>
                            <td className="whitespace-nowrap">{r.period}</td>
                            <td>
                              <div className="flex flex-wrap gap-x-4 gap-y-1">
                                {[...r.values]
                                  .sort(([a], [b]) => a.localeCompare(b))
                                  .map(([label, n]) => (
                                    <span key={label} className="whitespace-nowrap">
                                      {label}{" "}
                                      <strong>
                                        {fmt(n)}
                                        {label === "Average consumption" ? "%" : ""}
                                      </strong>
                                    </span>
                                  ))}
                              </div>
                            </td>
                            <td className="whitespace-nowrap text-muted-foreground">
                              {r.day}
                              {epoch(today) - epoch(r.day) > 2 && (
                                <span className="block text-amber-600">Needs refresh</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {name === "Hotwash" && (
                    <p className="mt-2 rounded-lg bg-muted/40 px-3 py-2 text-sm">
                      Website audio · {website} ·{" "}
                      <strong>
                        {ep.published > end || end < "2026-12-20" ? "—" : fmt(ep.listens)}
                      </strong>{" "}
                      sessions with 60 seconds of unmuted playback
                    </p>
                  )}
                  {absent.length > 0 && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      No native episode figures reported for {absent.join(", ")}.
                    </p>
                  )}
                </details>
              );
            })}
          </div>
        );
      })}
      <p className={note}>
        RSS downloads are attributed by beehiiv to the requesting app. Chrome is a browser. Missing
        figures stay blank. YouTube views and website clicks are separate from audio plays.
      </p>
    </section>
  );
}
