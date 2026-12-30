import { z } from "zod";

const path = z.enum(["direct", "sample", "other"]);
const observed = z.enum(["landing", "started", "completed", "signup", "pricing"]);
const verified = z.enum(["requested", "account", "checkout", "monthly", "pass"]);
export const publicStep = z
  .strictObject({
    v: z.literal(6),
    stage: observed,
    path: z.enum(["direct", "sample"]),
  })
  .refine((v) => v.path === "direct" || ["signup", "pricing"].includes(v.stage));
export const serverStep = z.strictObject({
  stage: verified,
  path,
  receipt: z.string().regex(/^[a-f0-9]{64}$/),
});
export const funnelRows = z.array(
  z.strictObject({
    day: z.iso.date(),
    stage: z.enum([
      ...observed.options,
      ...verified.options,
      "stripe_monthly",
      "stripe_pass",
      "stripe_checkout",
    ]),
    path: z.enum([...path.options, "all"]),
    hits: z.number().int().min(0).max(1000000),
  }),
);
type Rows = z.infer<typeof funnelRows>;
export function windowCounts(rows: Rows, end: string, days: number) {
  const start = new Date(Date.parse(end) - (days - 1) * 86400000).toISOString().slice(0, 10);
  const slice = rows.filter((r) => r.day >= start && r.day <= end);
  function total(stage: Rows[number]["stage"], route: "all" | "sample" | "landing" = "all") {
    const selected = slice.filter(
      (r) =>
        r.stage === stage &&
        (route === "all" || (route === "landing" ? r.path !== "other" : r.path === "sample")),
    );
    if (stage.startsWith("stripe_") && new Set(selected.map((r) => r.day)).size !== days)
      return null;
    return selected.reduce((n, r) => n + r.hits, 0);
  }
  const visits = total("landing")!,
    started = total("started")!,
    completed = total("completed")!;
  const monthly = total("stripe_monthly"),
    passes = total("stripe_pass"),
    checkout = total("stripe_checkout");
  const rate = (x: number | null, y: number | null) =>
    x !== null && y && x <= y ? ((100 * x) / y).toFixed(1) + "%" : "—";
  return {
    start,
    end,
    visits,
    started,
    completed,
    total,
    monthly,
    passes,
    checkout,
    rate,
    startRate: rate(started, visits),
    finishRate: rate(completed, started),
    accountRate: rate(total("account", "sample"), completed),
    paidRate: rate(monthly !== null && passes !== null ? monthly + passes : null, checkout),
  };
}
