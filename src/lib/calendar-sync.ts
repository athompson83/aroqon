import { z } from "zod";
import { calendarId, calendarUrl, finished, type Prospect } from "./outreach";
import { easternMeeting, googleSlot } from "./meeting-time";

type Slot = NonNullable<ReturnType<typeof googleSlot>>;
type Link = NonNullable<Prospect["google"]>;
const instant = z.iso.datetime({ offset: true });
const address = z.string().trim().pipe(z.email().max(254));
// Accept only the small, verified subset needed from the primary calendar.
// Titles and participant addresses are for matching and are never persisted.
const observation = z.strictObject({
  id: calendarId,
  start: instant,
  end: instant,
  updated: instant,
  status: z.literal("confirmed"),
  recurring: z.literal(false),
  owned: z.boolean(),
  url: calendarUrl.optional(),
  summary: z.string().max(500).optional(),
  contact: address.optional(),
  participants: z.array(address).max(200).optional(),
  key: z.uuid().optional(),
});
type Event = z.infer<typeof observation>;
export const syncInput = z.strictObject({
  lead: z.string().regex(/^[a-z0-9-]{1,80}$/),
  revision: z.number().int().positive(),
  events: z.array(observation).max(8),
  reserve: z.boolean().optional(),
});
type Request = z.infer<typeof syncInput>;
type Plan =
  | { action: "hold" | "same"; message: string }
  | { action: "link" | "import"; row: Prospect }
  | { action: "create" | "move"; row: Prospect; target: Slot; key: string };

const same = (a: Slot | null | undefined, b: Slot | null | undefined) =>
  !!a && !!b && a.start === b.start && a.end === b.end;
const hold = (message: string): Plan => ({ action: "hold", message });
const paused = (row: Prospect) =>
  finished(row.stage) || row.stage === "sending" || row.stage === "paused";
export function syncState(row: Prospect) {
  if (!row.meeting && !row.google) return "none";
  if (!row.meeting || paused(row)) return "paused";
  return row.google?.eventId &&
    !row.google.pending &&
    same(googleSlot(row.meeting), row.google.baseline)
    ? "linked"
    : "pending";
}

const normalized = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const mailbox = (s: string) => s.trim().toLowerCase();

// The caller supplies non-self organizer and attendee emails only. Include
// inactive prospects in ambiguity checks. Never infer aliases from dots or tags.
export function matchedLeadIds(rows: Prospect[], addresses: string[]): string[] {
  const emails = new Set(addresses.map(mailbox).filter(Boolean));
  return rows.filter((r) => emails.has(mailbox(r.email))).map((r) => r.id);
}

function identifiesByTitle(row: Prospect, event: Event, rows: Prospect[], local: Slot | null) {
  const title = normalized(event.summary ?? "");
  const company = normalized(row.company);
  const tag = /^partnerships?\s*:\s*(.+)$/.exec(title);
  if (tag && tag[1] !== company) return false;
  const matches = rows.filter((r) => normalized(r.company) === (tag?.[1] ?? company));
  if (matches.length !== 1 || matches[0].id !== row.id) return false;
  if (tag && event.owned) return true;
  // A company and existing start can still adopt a pre-existing invite.
  const named =
    title === company || title.startsWith(company + " ") || title.endsWith(" " + company);
  const scheduled = !!local && Date.parse(event.start) === Date.parse(local.start);
  return named && scheduled;
}

function reserve(
  row: Prospect,
  target: Slot,
  current: Link | undefined,
  previous: string[],
  now: Date,
  key: string,
): Plan {
  const google: Link = { ...current, previous, pending: { key, target, at: now.toISOString() } };
  return { action: current ? "move" : "create", row: { ...row, google }, key, target };
}

// Three-way comparison. No outbound write is allowed until writeOutreach
// accepts the reservation against this exact revision. An uncertain Google
// write is read back and reconciled, never retried by expiring the claim.
export function reconcile(rows: Prospect[], request: Request, now: Date, key: string): Plan {
  const row = rows.find((r) => r.id === request.lead);
  if (!row || row.revision !== request.revision)
    return hold("Refresh and compare the latest revision.");
  const g = row.google;
  if (paused(row) || (g && !row.meeting)) return hold("Sync is paused for this prospect.");
  const local = row.meeting ? googleSlot(row.meeting) : null;
  if (row.meeting && !local) return hold("Check the Eastern time and same-day end.");
  const events = request.events;
  if (
    new Set(events.map((e) => e.id)).size !== events.length ||
    events.some((e) =>
      rows.some(
        (r) =>
          r.google?.previous?.includes(e.id) ||
          (r.id !== row.id &&
            (r.google?.eventId === e.id || (e.key && r.google?.pending?.key === e.key))),
      ),
    )
  ) {
    return hold("Repeated or previously linked event. Check its original prospect.");
  }
  let previous = [...(g?.previous ?? [])];
  const linked = events.find((e) => e.id === g?.eventId);
  const candidates = events.filter((e) => e.id !== g?.eventId);
  const pending = g?.pending;
  let target = local;
  if (g?.eventId) {
    if (!linked || !g.baseline || !local)
      return hold("Read the linked Google event before continuing. Never replace it.");
    const meeting = easternMeeting(linked.start, linked.end);
    const remote = meeting && googleSlot(meeting);
    if (!meeting || !remote || Date.parse(linked.updated) < Date.parse(g.updated!))
      return hold("Check the latest event and its time range.");
    const localChanged = !same(local, g.baseline);
    const remoteChanged = !same(remote, g.baseline);
    const completed = Date.parse(g.baseline.end) <= now.getTime() && !remoteChanged;
    if (completed && !pending && (localChanged || candidates.length)) {
      // A new appointment must never reschedule a completed Google event.
      if (previous.length >= 200) return hold("Review the archived meetings.");
      previous = [...previous, g.eventId];
      if (!localChanged) target = null;
    } else {
      if (candidates.length)
        return hold("Multiple Google events for this prospect. Review before changing either.");
      if (same(local, remote) && !pending && !remoteChanged) {
        return { action: "same", message: "Already linked. No changes needed." };
      }
      if (pending && !same(remote, pending.target))
        return hold("A change is reserved. Verify Google before continuing.");
      if (pending && !same(local, pending.target))
        return hold("HQ changed during the reservation. Review both times.");
      if (!same(local, remote) && localChanged) {
        if (remoteChanged)
          return hold("Both times changed. Choose the agreed time before syncing.");
        if (!linked.owned || Date.parse(local.start) <= now.getTime())
          return hold("Check the organizer or start time.");
        if (!request.reserve)
          return hold("A Google update is needed. Check for conflicts before reserving.");
        return reserve(row, local, g, previous, now, key);
      }
      const google = {
        eventId: linked.id,
        updated: linked.updated,
        url: linked.url ?? g.url,
        baseline: remote,
        previous,
      };
      return same(local, remote)
        ? { action: "link", row: { ...row, google } }
        : { action: "import", row: { ...row, google, meeting } };
    }
  }

  if (candidates.length > 1) return hold("Multiple possible matches. Do not create another event.");
  const event = candidates[0];
  if (!event) {
    if (pending)
      return hold("Already reserved. Look up the reservation in Google before continuing.");
    if (!target || Date.parse(target.start) <= now.getTime())
      return hold("No upcoming HQ meeting.");
    if (!request.reserve) return hold("Check for existing events and conflicts before reserving.");
    return reserve(row, target, undefined, previous, now, key);
  }
  const meeting = easternMeeting(event.start, event.end);
  const remote = meeting && googleSlot(meeting);
  if (!meeting || !remote || (!pending && Date.parse(remote.end) <= now.getTime()))
    return hold("Check the event date and Eastern time.");
  const participants = event.participants ?? [];
  const matches = matchedLeadIds(
    rows,
    event.contact ? [...participants, event.contact] : participants,
  );
  if (
    (event.contact && mailbox(event.contact) !== mailbox(row.email)) ||
    matches.length > 1 ||
    (matches.length === 1 && matches[0] !== row.id)
  )
    return hold("Check the meeting participants. Another prospect matches this event.");
  const emailMatch = matches.length === 1;
  if (pending) {
    if (
      !same(pending.target, remote) ||
      !same(target, remote) ||
      (event.key ? event.key !== pending.key : !emailMatch)
    ) {
      return hold("Verify the reserved event and its exact time.");
    }
  } else if (!emailMatch && !identifiesByTitle(row, event, rows, target)) {
    return hold("Check the company name, verified participant and meeting time.");
  }
  if (
    target &&
    !same(target, remote) &&
    !(row.meeting && !row.meeting.end && target.start === remote.start)
  )
    return hold("The existing dates or times disagree. Review before linking.");
  const google = {
    eventId: event.id,
    url: event.url,
    updated: event.updated,
    baseline: remote,
    previous,
  };
  return same(target, remote)
    ? { action: "link", row: { ...row, google } }
    : { action: "import", row: { ...row, meeting, google } };
}
