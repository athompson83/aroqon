import type { Prospect } from "./outreach";

export type Meeting = NonNullable<Prospect["meeting"]>;

const eastern = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function wallTime(ms: number) {
  const parts = Object.fromEntries(eastern.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

// Date.parse normalizes some invalid dates (e.g. February 30) into the next month.
function validMinute(value: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return false;
  const ms = Date.parse(value + ":00Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 16) === value;
}

function easternInstant(value: string): number | null {
  if (!validMinute(value)) return null;
  const local = Date.parse(value + ":00Z");
  // Sample both sides of a possible DST transition. A skipped minute has no
  // match and a repeated minute has two, which HQ's wall-clock field cannot distinguish.
  const matches = new Set<number>();
  for (const sample of [local - 86_400_000, local + 86_400_000]) {
    const offset = Date.parse(wallTime(sample) + ":00Z") - sample;
    const candidate = local - offset;
    if (Number.isFinite(candidate) && wallTime(candidate) === value) matches.add(candidate);
  }
  return matches.size === 1 ? [...matches][0] : null;
}

export function googleSlot(meeting: Meeting): { start: string; end: string } | null {
  const start = easternInstant(meeting.date + "T" + meeting.start);
  if (start === null) return null;
  let end: number | null;
  if (meeting.end === undefined) {
    end = start + 20 * 60_000;
    const localEnd = wallTime(end);
    if (localEnd.slice(0, 10) !== meeting.date || easternInstant(localEnd) !== end) return null;
  } else {
    end = easternInstant(meeting.date + "T" + meeting.end);
  }
  if (end === null || end <= start) return null;
  return { start: new Date(start).toISOString(), end: new Date(end).toISOString() };
}

function googleInstant(value: string): number | null {
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d)(?::00(?:\.0+)?)?(Z|[+-]\d\d:?\d\d)$/.exec(value);
  if (!match || !validMinute(match[1])) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function easternMeeting(start: string, end: string): Required<Meeting> | null {
  const from = googleInstant(start);
  const to = googleInstant(end);
  if (from === null || to === null || to <= from) return null;
  const [date, startTime] = wallTime(from).split("T");
  const [endDate, endTime] = wallTime(to).split("T");
  if (date !== endDate || endTime <= startTime) return null;
  const meeting = { date, start: startTime, end: endTime };
  // Only accept times we can send back unchanged, including on the fall-back day.
  const slot = googleSlot(meeting);
  return slot?.start === new Date(from).toISOString() && slot.end === new Date(to).toISOString()
    ? meeting
    : null;
}
