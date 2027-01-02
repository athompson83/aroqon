import { z } from "zod";
import { epoch, prefix, sourceFor } from "./human";
import type { Reading } from "./metricool";

// The reach feed keeps the most recent measurement per label, so never
// combine metrics from different snapshots into a single dated issue.
export function snapshot(rows: Reading[]) {
  const day = rows.reduce((d, r) => (r.day > d ? r.day : d), "");
  const values = new Map(rows.filter((r) => r.day === day).map((r) => [r.label, r.value]));
  return { day, values };
}

export function emailIssues(rows: Reading[]) {
  const groups = new Map<string, Reading[]>();
  for (const r of rows) {
    const date = /^Newsletter (\d{4}-\d\d-\d\d)$/.exec(r.source)?.[1];
    if (!date || !z.iso.date().safeParse(date).success) continue;
    const group = groups.get(date) ?? [];
    group.push(r);
    groups.set(date, group);
  }
  return Array.from(groups, ([date, rows]) => ({ date, ...snapshot(rows) })).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
}

export function referrals(rows: Reading[], site: string, today: string) {
  const sums = new Map<string, number>();
  for (const r of rows) {
    if (r.source !== sourceFor(site)) continue;
    const age = epoch(today) - epoch(r.day);
    const tag = prefix(r.day);
    if (age < 0 || age >= 28 || !r.label.startsWith(tag)) continue;
    const match =
      /^(visit|signup_click|share_click|sponsor_open|calculator_click)\.(friend|sister|newsletter|search|social|external|direct)$/.exec(
        r.label.slice(tag.length),
      );
    if (match && Number.isSafeInteger(r.value) && r.value >= 0) {
      const kind = match[1];
      sums.set(kind, (sums.get(kind) ?? 0) + r.value);
    }
  }
  return sums;
}

const statuses = new Map([
  ["duplicate skipped", "Duplicate skipped"],
  ["outside window", "Outside send window"],
  ["empty list", "No eligible subscribers"],
  ["broadcast queued", "Broadcast queued"],
]);

// Read the same delivery log as Analytics. Private previews never qualify as sends.
export function checksFor(history: string[], publication: string) {
  return history.flatMap((row) => {
    const [name, time, log] = row.split(" · ");
    if (name !== publication || !time || !log) return [];
    const match = /^(Scheduled|Manual) issue (\d+|unknown) (.+?)(?: (\d+) eligible)?$/.exec(log);
    if (!match) return [];
    const [, mode, issue, status, eligible] = match;
    return [
      {
        time,
        mode,
        issue: issue === "unknown" ? "Issue unknown" : "Issue " + issue,
        status: statuses.get(status) ?? "Review required",
        eligible,
      },
    ];
  });
}
