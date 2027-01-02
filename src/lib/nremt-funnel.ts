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
const placements = z.enum(["home", "study", "session", "exam", "cody", "ecg", "anatomy", "access"]);
export const serverStep = z
  .strictObject({
    stage: verified,
    path,
    receipt: z.string().regex(/^[a-f0-9]{64}$/),
    entry: placements.optional(),
    link: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .refine(
    (v) =>
      (!v.entry || v.stage === "checkout") &&
      (!v.link || v.stage === "monthly" || v.stage === "pass"),
  );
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
// Require one complete set of live Stripe totals per Eastern checkout day.
// Return counts, sandbox fixtures and partial dates cannot fill a gap.
export function stripeHistory(rows: Rows, end: string) {
  const groups = new Map<string, Rows>();
  for (const row of rows) {
    if (row.path !== "all" || !row.stage.startsWith("stripe_") || row.day > end) continue;
    const day = groups.get(row.day) ?? [];
    day.push(row);
    groups.set(row.day, day);
  }
  const history = [];
  for (const [day, items] of groups) {
    const count = (stage: Rows[number]["stage"]) => items.find((r) => r.stage === stage)?.hits;
    const checkout = count("stripe_checkout"),
      monthly = count("stripe_monthly"),
      passes = count("stripe_pass");
    if (
      items.length === 3 &&
      checkout !== undefined &&
      monthly !== undefined &&
      passes !== undefined &&
      monthly + passes <= checkout
    )
      history.push({ day, checkout, monthly, passes });
  }
  return history.sort((a, b) => b.day.localeCompare(a.day));
}

export function windowCounts(rows: Rows, end: string, days: number) {
  const start = new Date(Date.parse(end) - (days - 1) * 86400000).toISOString().slice(0, 10);
  const slice = rows.filter((r) => r.day >= start && r.day <= end);
  const reconciledDays = stripeHistory(slice, end).length;
  function total(stage: Rows[number]["stage"], route: "all" | "sample" | "landing" = "all") {
    const selected = slice.filter(
      (r) =>
        r.stage === stage &&
        (stage.startsWith("stripe_") ? r.path === "all" : r.path !== "all") &&
        (route === "all" || (route === "landing" ? r.path !== "other" : r.path === "sample")),
    );
    if (stage.startsWith("stripe_") && (reconciledDays !== days || selected.length !== days))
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
    reconciledDays,
    paidRate: rate(monthly !== null && passes !== null ? monthly + passes : null, checkout),
  };
}

export const freeStep = z.union([
  z.strictObject({
    v: z.literal(7),
    stage: z.enum(["workspace", "finished"]),
    entry: z.literal("workspace"),
  }),
  z.strictObject({ v: z.literal(7), stage: z.enum(["compare", "review"]), entry: placements }),
]);
export const freeRows = z.array(
  z.strictObject({
    day: z.iso.date(),
    stage: z.enum(["workspace", "finished", "compare", "review", "checkout", "monthly", "pass"]),
    entry: z.enum(["workspace", ...placements.options]),
    hits: z.number().int().min(1).max(1000000),
  }),
);
export function freeCounts(rows: z.infer<typeof freeRows>, start: string, end: string) {
  const window = rows.filter((r) => r.day >= start && r.day <= end);
  const count = (
    entry: z.infer<typeof freeRows>[number]["entry"],
    stage: z.infer<typeof freeRows>[number]["stage"],
  ) => window.reduce((sum, r) => (r.entry === entry && r.stage === stage ? sum + r.hits : sum), 0);
  const labels = {
    home: "Dashboard",
    study: "Study tools",
    session: "Session results",
    exam: "Exams",
    cody: "Ask Cody",
    ecg: "ECG Lab",
    anatomy: "Anatomy Lab",
    access: "Plans & access",
  };
  const sources = placements.options.map((entry) => ({
    label: labels[entry],
    compare: count(entry, "compare"),
    review: count(entry, "review"),
    checkout: count(entry, "checkout"),
    monthly: count(entry, "monthly"),
    pass: count(entry, "pass"),
  }));
  return {
    visits: count("workspace", "workspace"),
    finished: count("workspace", "finished"),
    sources,
  };
}
