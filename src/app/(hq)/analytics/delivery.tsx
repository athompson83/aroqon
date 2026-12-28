import { countAudience } from "@/lib/audience-counter";
import { readReach } from "@/lib/hq";
import { sourceFor, prefix } from "@/lib/human";
import { history, run } from "@/lib/newsletter-delivery";
import { isOwner } from "@/lib/auth";
import { revalidatePath } from "next/cache";
async function check(test: boolean) {
  "use server";
  if (!(await isOwner())) throw Error("Unauthorized");
  await run(test, false);
  revalidatePath("/analytics");
}
async function verifyCounters() {
  "use server";
  if (!(await isOwner()) || process.env.VERCEL_ENV !== "production") throw Error("Unauthorized");
  for (const site of ["the-239", "the-ai-signal"]) await countAudience(site, ["synthetic.qa"]);
  revalidatePath("/analytics");
}
export async function Delivery() {
  if (!(await isOwner())) return null;
  const metrics = await readReach(28).catch(() => null);
  const rows = await history().catch(() => ["Delivery history unavailable"]);
  return (
    <section
      id="delivery"
      className="grid grid-cols-1 gap-4 text-sm leading-relaxed xl:grid-cols-2 [overflow-wrap:anywhere] [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_button]:text-primary"
    >
      <div className="min-w-0 rounded-xl border bg-card p-5">
        <h2>Newsletter delivery</h2>
        <p>
          The 239 and The AI Signal · Daily at 15:00 UTC · Latest issue published today or yesterday
          after Dec 24, 2026. Separate subscriber lists. Review locked attempts in Resend before
          intervening.
        </p>
        <div className="my-4 flex flex-wrap gap-x-5 gap-y-2">
          <form action={check.bind(null, false)}>
            <button style={{ textDecoration: "underline" }}>Check new issues</button>
          </form>
          <form action={check.bind(null, true)}>
            <button style={{ textDecoration: "underline" }}>Send private tests</button>
          </form>
        </div>
        {rows.length
          ? rows
              .filter((r, i) => i < 6 || i >= rows.length - 6)
              .map((r, i) => <div key={i}>{r}</div>)
          : "No checks recorded."}
      </div>
      <div className="min-w-0 rounded-xl border bg-card p-5">
        <h2>Publication referrals · last 28 days</h2>
        <form action={verifyCounters}>
          <button style={{ textDecoration: "underline" }}>Test counters with synthetic data</button>
        </form>
        <p>
          Observed visits and clicks, not unique subscribers. QA traffic excluded.{" "}
          <a href="/partnerships" style={{ textDecoration: "underline" }}>
            Review sponsor inquiries by source →
          </a>
        </p>
        {["the-239", "the-ai-signal"].map((site) => {
          const sums: Record<string, number> = {};
          let qa = 0;
          for (const r of metrics?.reports || []) {
            if (r.source !== sourceFor(site) || !r.label.startsWith(prefix(r.day))) continue;
            const k = r.label.slice(prefix(r.day).length);
            if (k.endsWith(".qa")) {
              qa += r.value;
              continue;
            }
            sums[k] = (sums[k] || 0) + r.value;
          }
          return (
            <div key={site} style={{ marginBlock: 14 }}>
              <strong>{site === "the-239" ? "The 239" : "The AI Signal"}</strong>
              {Object.entries(sums).map(([k, n]) => (
                <div key={k}>
                  {k.replaceAll("_", " ").replace(".", " · ")} — {n}
                </div>
              ))}
              {!metrics
                ? " Metrics unavailable"
                : !Object.keys(sums).length
                  ? " Awaiting traffic"
                  : null}
              <details>
                <summary>Tracking checks and sponsorship prospects</summary>
                <p>Excluded QA events in this window — {qa}</p>
                <p>
                  Uncontacted prospects based on the Dec 24 edition. No sponsor interest or revenue
                  assumed.
                </p>
                {site === "the-239" ? (
                  <ul>
                    <li>Savour Coffee · Test a weekend coffee stop with a tracked menu link.</li>
                    <li>
                      Florida Everblades · Propose a game-night listing with ticket clicks measured
                      separately.
                    </li>
                    <li>Naples Art · Explore an event calendar exchange to attract readers.</li>
                  </ul>
                ) : (
                  <ul>
                    <li>
                      Mistral · Explore a labeled Discovery workflow demo for readers comparing
                      research tools.
                    </li>
                    <li>
                      Anthropic · Assess workshop sponsorship for reproducible AI experiments.
                    </li>
                  </ul>
                )}
                <p>
                  Start with a no-cost reader exchange. Before pitching paid placements, document
                  opt-ins and measured clicks. Keep paid material separate from editorial coverage.
                </p>
              </details>
            </div>
          );
        })}
      </div>
    </section>
  );
}
