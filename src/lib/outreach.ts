import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9-]{1,80}$/);
const source = z
  .url()
  .max(1600)
  .refine((raw) => {
    const u = new URL(raw);
    return (
      !u.username &&
      !u.password &&
      !u.port &&
      u.protocol === "https:" &&
      [
        "www.linkedin.com",
        "linkedin.com",
        "mail.google.com",
        "resend.com",
        "hq.aroqon.com",
      ].includes(u.hostname)
    );
  });
export const activity = z.strictObject({
  id: z.string().trim().min(1).max(500),
  at: z.iso.datetime({ offset: true }),
  channel: z.enum(["linkedin", "gmail", "resend"]),
  kind: z.enum([
    "pitch",
    "proposal",
    "reply",
    "auto_reply",
    "ack",
    "followup",
    "bounce",
    "opt_out",
  ]),
  body: z.string().trim().min(1).max(16000),
  subject: z.string().max(500).optional(),
  link: source.optional(),
  attachment: z.string().max(500).optional(),
});
export const stage = z.enum([
  "contacted",
  "proposal",
  "replied",
  "meeting",
  "negotiating",
  "paused",
  "declined",
  "booked",
  "closed",
  "opted_out",
  "sending",
]);
// Store local Eastern dates and HH:mm times without a browser timezone conversion.
const clock = z.iso.time({ precision: -1 });
export const meeting = z
  .strictObject({ date: z.iso.date(), start: clock, end: clock.optional() })
  .refine(({ start, end }) => end === undefined || end > start);

export const calendarId = z.string().regex(/^[a-zA-Z0-9_-]{5,1024}$/);
export const calendarUrl = z
  .url()
  .max(3000)
  .refine((raw) => {
    const url = new URL(raw);
    return (
      !url.username &&
      !url.password &&
      !url.port &&
      url.protocol === "https:" &&
      ((url.hostname === "www.google.com" && url.pathname === "/calendar/event") ||
        (url.hostname === "calendar.google.com" && url.pathname === "/calendar/event")) &&
      !!url.searchParams.get("eid")
    );
  });
const slot = z.strictObject({ start: z.iso.datetime(), end: z.iso.datetime() });
// Only the owner sync action can set this field. Ordinary edits carry it forward
// with the prospect's revision. A reservation survives a lost browser response.
const google = z
  .strictObject({
    eventId: calendarId.optional(),
    url: calendarUrl.optional(),
    baseline: slot.optional(),
    updated: z.iso.datetime({ offset: true }).optional(),
    pending: z.strictObject({ key: z.uuid(), target: slot, at: z.iso.datetime() }).optional(),
    previous: z.array(calendarId).max(200).optional(),
  })
  .refine((g) => (g.eventId ? !!g.baseline && !!g.updated : !!g.pending && !g.baseline && !g.url));

// Private planning fields never participate in eligibility or reservations.
const planning = {
  meeting: meeting.nullable().optional(),
  review: z.iso.date().nullable().optional(),
  nextStep: z.string().trim().max(600).optional(),
  brief: z.string().trim().max(6500).optional(),
};
export const finished = (value: z.infer<typeof stage>) =>
  ["declined", "closed", "opted_out"].includes(value);
const base = z.strictObject({
  ...planning,
  google: google.optional(),
  id: slug,
  company: z.string().trim().min(1).max(160),
  name: z.string().max(160),
  email: z.union([z.email().max(254), z.literal("")]),
  topic: z.string().trim().min(1).max(260),
  stage,
  amount: z.number().nonnegative().max(10000000).nullable(),
  note: z.string().max(4000),
  due: z.iso.date().nullable(),
  revision: z.number().int().nonnegative(),
  events: z.array(activity).min(1).max(200),
});
export type Prospect = z.infer<typeof base>;
export const easternDay = (now: Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" }).format(now);
export function nextTouch(day: string) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 9);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
export const followups = (p: Prospect) => p.events.filter((e) => e.kind === "followup").length;
export const target = (p: Prospect) =>
  p.events.findLast((e) => e.kind === "pitch" || e.kind === "proposal");
export const limit = (p: Prospect) => (target(p)?.kind === "proposal" ? 1 : 2);
export function eligible(p: Prospect) {
  const ask = target(p);
  if (!ask || followups(p) >= limit(p)) return false;
  return !p.events.some(
    (e) =>
      e.kind === "opt_out" ||
      e.kind === "bounce" ||
      (["auto_reply", "reply"].includes(e.kind) && Date.parse(e.at) >= Date.parse(ask.at)),
  );
}
export function canReserve(p: Prospect, today: string) {
  return !!(p.due && p.due <= today && ["contacted", "proposal"].includes(p.stage) && eligible(p));
}
export const prospect = base.refine((p) => {
  if (!p.email && !p.name.trim()) return false;
  if (p.events.some((e, i) => i > 0 && Date.parse(p.events[i - 1].at) > Date.parse(e.at)))
    return false;
  if (new Set(p.events.map((e) => e.id)).size !== p.events.length) return false;
  if (p.events.some((e) => e.kind === "opt_out") && p.stage !== "opted_out") return false;
  if (p.stage === "sending" && !eligible(p)) return false;
  if (finished(p.stage) && p.review) return false;
  if (p.due && (!eligible(p) || !["contacted", "proposal"].includes(p.stage))) return false;
  return true;
});
export const seed = z
  .array(prospect.refine((p) => p.revision === 0 && p.stage !== "sending" && !p.google))
  .min(1)
  .max(50);
const meta = { id: slug, revision: z.number().int().positive() };

const tableStage = stage.exclude(["sending", "opted_out"]);
export function editableStage(value: Prospect["stage"]): value is z.infer<typeof tableStage> {
  return value !== "sending" && value !== "opted_out";
}
export const bulkEdit = z.strictObject({
  rows: z
    .array(z.strictObject(meta))
    .min(1)
    .max(500)
    .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length),
  changes: z
    .strictObject({
      stage: tableStage.optional(),
      review: planning.review,
      nextStep: planning.nextStep,
    })
    .refine((changes) => Object.values(changes).some((value) => value !== undefined)),
});
export type BulkChanges = z.infer<typeof bulkEdit>["changes"];

export const edit = z.discriminatedUnion("mode", [
  z.strictObject({ ...meta, mode: z.literal("reserve") }),
  z.strictObject({
    ...meta,
    mode: z.literal("edit"),
    ...planning,
    email: z.string().trim().pipe(z.email().max(254)).optional(),
    stage: stage.exclude(["sending"]),
    note: z.string().max(4000),
    due: z.iso.date().nullable(),
  }),
  z.strictObject({ ...meta, mode: z.literal("log"), event: activity }),
]);
export function transition(
  row: Prospect,
  change: z.infer<typeof edit>,
  now = new Date(),
): Prospect | null {
  if (row.id !== change.id || row.revision !== change.revision) return null;
  const p = { ...row };
  if (change.mode === "reserve") {
    if (!canReserve(row, easternDay(now))) return null;
    p.stage = "sending";
    p.due = null;
  } else if (change.mode === "edit") {
    if (row.stage === "opted_out" && change.stage !== "opted_out") return null;
    if (change.email !== undefined) {
      if (row.email || !editableStage(row.stage) || change.stage === "opted_out") return null;
      p.email = change.email;
    }
    p.stage = change.stage;
    p.note = change.note;
    if (change.meeting !== undefined) p.meeting = change.meeting;
    if (change.review !== undefined) p.review = change.review;
    if (change.nextStep !== undefined) p.nextStep = change.nextStep;
    if (change.brief !== undefined) p.brief = change.brief;
    p.due = ["contacted", "proposal"].includes(p.stage) ? change.due : null;
    if (p.due && (!eligible(p) || row.stage === "sending")) return null;
  } else {
    const e = change.event;
    if (Date.parse(e.at) > now.getTime() + 5 * 60000 || p.events.some((x) => x.id === e.id))
      return null;
    if (
      e.kind === "followup" &&
      (p.stage !== "sending" ||
        !eligible(p) ||
        target(p)?.channel !== e.channel ||
        Date.parse(e.at) <= Date.parse(p.events[p.events.length - 1].at) ||
        easternDay(new Date(e.at)) !== easternDay(now))
    )
      return null;
    if (e.kind === "proposal" || e.kind === "pitch") return null;
    p.events = [...row.events, e].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    if (e.kind === "followup") {
      p.stage = eligible(p) ? "contacted" : "closed";
      p.due = eligible(p) ? nextTouch(easternDay(new Date(e.at))) : null;
    } else {
      p.due = null;
      if (e.kind === "opt_out" || row.stage === "opted_out") p.stage = "opted_out";
      else if (["meeting", "negotiating"].includes(row.stage) && ["ack", "reply"].includes(e.kind))
        p.stage = row.stage;
      else if (!["booked", "declined"].includes(row.stage))
        p.stage = e.kind === "reply" || e.kind === "ack" ? "replied" : "paused";
    }
  }
  if (finished(p.stage)) p.review = null;
  const checked = prospect.safeParse(p);
  return checked.success ? checked.data : null;
}
