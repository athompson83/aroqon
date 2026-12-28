import { z } from "zod";

const count = z.int().nonnegative().nullable();
const version = z.string().regex(/^\d{1,12}(?:\.\d{1,12}){0,3}$/);
const label = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\r\n<>]+$/);

const build = z.strictObject({
  version,
  number: version,
  status: label,
  days: z.int().min(0).max(90).nullable(),
  group: z.boolean(),
  invites: count,
  installs: count,
  sessions: count,
  crashes: count,
  feedback: count,
});

// One complete seven-day App Analytics window. Never mix beta and store sessions.
const store = z.strictObject({
  end: z.iso.date(),
  downloads: count,
  proceedsUSD: z.number().finite().nullable(),
  activeDevices: count,
  crashes: count,
});

const record = z
  .strictObject({
    id: z.string().regex(/^[1-9]\d{5,14}$/),
    team: z.uuid(),
    name: label,
    version,
    state: label,
    selected: version.nullable(),
    builds: z.array(build).min(1).max(20),
    store: store.nullable(),
  })
  .refine(
    (r) => new Set(r.builds.map((b) => b.version + "/" + b.number)).size === r.builds.length,
    "Duplicate version and build number.",
  );

const observedAt = z.iso.datetime({ offset: true });
const reading = record.safeExtend({ observedAt });
export type Reading = z.infer<typeof reading>;
export type Build = Reading["builds"][number];
export const portfolio = z
  .array(reading)
  .max(200)
  .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length);
const batch = z
  .strictObject({
    observedAt,
    apps: z.array(record).min(1).max(100),
  })
  .refine((v) => new Set(v.apps.map((r) => r.id)).size === v.apps.length, "Duplicate app ID.");

export function distributed(b: Build) {
  return (
    b.group ||
    [b.invites, b.installs, b.sessions, b.feedback, b.crashes].some((n) => n && n > 0) ||
    /^(testing|in testing)$/i.test(b.status)
  );
}

export function mergeReadings(current: Reading[], input: unknown, now: number) {
  const parse = batch.safeParse(input);
  if (!parse.success) {
    const issue = parse.error.issues[0];
    throw new Error("Check " + (issue.path.join(".") || "the import") + ". " + issue.message);
  }
  const { observedAt: at, apps } = parse.data;
  const time = Date.parse(at);
  if (time > now + 60_000) throw new Error("The reading time is in the future.");
  const index = new Map(current.map((r) => [r.id, r]));
  for (const app of apps) {
    const old = index.get(app.id);
    if (old && old.team !== app.team) throw new Error("Apple team changed. Check the app ID.");
    if (!old && !app.builds.some(distributed))
      throw new Error(app.name + " needs evidence of TestFlight distribution.");
    if (old && time < Date.parse(old.observedAt))
      throw new Error("A newer reading exists for " + app.name + ".");
    if (app.store && Date.parse(app.store.end) + 86400000 > time)
      throw new Error("Check the App Analytics end date.");
    const next = { ...app, observedAt: new Date(time).toISOString() };
    if (
      old &&
      time === Date.parse(old.observedAt) &&
      JSON.stringify({ ...old, observedAt: next.observedAt }) !== JSON.stringify(next)
    )
      throw new Error("Use a new observation time for changed readings.");
    index.set(app.id, next);
  }
  return portfolio.parse([...index.values()]);
}

export const stages = [
  "All apps",
  "Preparing",
  "App Review",
  "Distribution",
  "Needs attention",
] as const;
export type Stage = (typeof stages)[number];

export function stageOf(state: string): Stage {
  if (
    /not available|rejected|removed|invalid|issue|action|unresolved|pending contract|replaced/i.test(
      state,
    )
  )
    return "Needs attention";
  if (/waiting for review|in review/i.test(state)) return "App Review";
  if (
    /ready for (sale|distribution)|pending .*release|processing for distribution|available on/i.test(
      state,
    )
  )
    return "Distribution";
  return "Preparing";
}

export function remaining(app: Reading, b: Build, now: number) {
  if (/expired/i.test(b.status)) return 0;
  if (b.days === null) return null;
  const elapsed = Math.floor(Math.max(0, now - Date.parse(app.observedAt)) / 86400000);
  return Math.max(0, b.days - elapsed);
}

export function attention(app: Reading, now: number) {
  const b = app.builds[0];
  const days = remaining(app, b, now);
  const stage = stageOf(app.state);
  if (now - Date.parse(app.observedAt) > 36 * 3600000)
    return { text: "Reading over 36 hours old. Check App Store Connect.", urgent: true };
  if (stage === "Needs attention")
    return { text: "Check Apple’s review messages before resubmitting.", urgent: true };
  if ((b.crashes ?? 0) > 0)
    return { text: "Review crash reports for build " + b.number + ".", urgent: true };
  if (/invalid|failed|rejected|missing compliance/i.test(b.status))
    return { text: "Resolve the build status in TestFlight.", urgent: true };
  if (days !== null && days <= 14)
    return {
      text: days
        ? "Plan a replacement beta within " + days + " days."
        : "Check beta expiry and plan a replacement.",
      urgent: true,
    };
  if ((b.feedback ?? 0) > 0) return { text: "Read the latest tester feedback.", urgent: true };
  const sameRelease = app.version.replace(/(\.0)+$/, "") === b.version.replace(/(\.0)+$/, "");
  const differs = app.selected && (app.selected !== b.number || !sameRelease);
  if (stage === "App Review" && differs)
    return {
      text: "Apple has build " + app.selected + ". Test build " + b.number + " separately.",
      urgent: false,
    };
  if (!distributed(b)) {
    const last = app.builds.find(distributed);
    return {
      text:
        "No test group or activity shown for build " +
        b.number +
        "." +
        (last ? " Last distributed build is " + last.number + "." : ""),
      urgent: stage === "App Review",
    };
  }
  if (stage === "App Review")
    return { text: "Watch App Review for a decision or message.", urgent: false };
  if (stage === "Distribution")
    return { text: "Check storefront availability and App Analytics.", urgent: false };
  if (!b.installs)
    return {
      text: "Confirm a tester has installed build " + b.number + " before submission.",
      urgent: false,
    };
  if (!app.selected)
    return { text: "Choose a tested build for the App Store version.", urgent: false };
  if (differs) return { text: "Confirm which build to submit after testing.", urgent: false };
  return { text: "Check release details and complete submission.", urgent: false };
}
