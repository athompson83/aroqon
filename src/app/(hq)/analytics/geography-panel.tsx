import { countBand, countryName, regionName } from "@/lib/geography";
import { readGeography } from "@/lib/hq";

export async function GeographyPanel({ site }: { site: string }) {
  const report = await readGeography(site).catch(() => null);
  return (
    <section
      aria-labelledby="geography-title"
      className="rounded-xl border bg-card p-5 shadow-sm"
    >
      <h2 id="geography-title" className="text-xl font-semibold">
        Geography
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Approximate public pageviews, not unique people. Last completed
        Monday–Sunday week, Eastern time. Small groups are hidden and counts are
        shown in ranges.
      </p>
      {!report ? (
        <p className="mt-4 text-sm">Geography is unavailable right now.</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            Week of {report.weekStart}
          </p>
          {report.rows.length === 0 ? (
            <p className="mt-4 text-sm">
              Not enough pageviews to show a location breakdown yet.
            </p>
          ) : (
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              {[false, true].map((regional) => {
                const entries = report.rows.filter(
                  (item) => Boolean(item.region) === regional,
                );
                return (
                  <div key={String(regional)}>
                    <h3 className="mb-2 font-medium">
                      {regional ? "States and regions" : "Countries"}
                    </h3>
                    {entries.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No groups large enough to show.
                      </p>
                    ) : (
                      <ul className="divide-y">
                        {entries.map(({ country, region, band }) => (
                          <li
                            key={country + "/" + (region ?? "")}
                            className="flex justify-between gap-3 py-2 text-sm"
                          >
                            <span>
                              {region
                                ? regionName(country, region)
                                : countryName(country)}
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {countBand(band)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
