import type { Prospect } from "./outreach";

export type CalendarKind = "meeting" | "review" | "automatic";
export type CalendarItem = { row: Prospect; kind: CalendarKind; day: string };
export type ScheduleDraft = { kind: "meeting" | "review"; day: string; revision: number };

function clock(time: string) {
  const hour = Number(time.slice(0, 2));
  return (hour % 12 || 12) + time.slice(2) + (hour < 12 ? " AM" : " PM");
}

export function meetingTime(meeting: NonNullable<Prospect["meeting"]>) {
  return clock(meeting.start) + (meeting.end ? " – " + clock(meeting.end) : "");
}

const priority: Record<CalendarKind, number> = { meeting: 0, review: 1, automatic: 2 };

export function calendarItems(rows: Prospect[]): CalendarItem[] {
  const items: CalendarItem[] = [];
  for (const row of rows) {
    if (row.stage === "opted_out") continue;
    if (row.meeting) items.push({ row, kind: "meeting", day: row.meeting.date });
    if (row.review) items.push({ row, kind: "review", day: row.review });
    if (row.due && (row.stage === "contacted" || row.stage === "proposal")) {
      items.push({ row, kind: "automatic", day: row.due });
    }
  }
  return items.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      priority[a.kind] - priority[b.kind] ||
      (a.kind === "meeting" ? a.row.meeting!.start.localeCompare(b.row.meeting!.start) : 0) ||
      a.row.company.localeCompare(b.row.company, "en-US") ||
      a.row.id.localeCompare(b.row.id),
  );
}

// These are already Eastern calendar days. UTC arithmetic keeps them independent
// of the browser's time zone and changes in daylight saving time.
const midnight = (day: string) => new Date(day + "T00:00:00Z");
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

export function moveDay(day: string, amount: number): string {
  const date = midnight(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return isoDay(date);
}

export function moveMonth(day: string, amount: number): string {
  const date = midnight(day);
  const requested = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + amount + 1, 0);
  date.setUTCDate(Math.min(requested, date.getUTCDate()));
  return isoDay(date);
}

export function monthDays(day: string): string[] {
  const month = midnight(day);
  month.setUTCDate(1);
  const first = isoDay(month);
  const offset = month.getUTCDay();
  month.setUTCMonth(month.getUTCMonth() + 1, 0);
  const length = offset + month.getUTCDate() > 35 ? 42 : 35;
  return Array.from({ length }, (_, i) => moveDay(first, i - offset));
}
