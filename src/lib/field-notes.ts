import { z } from "zod";
import type { Reading } from "./metricool";

export const topics = [
  "capno",
  "shock",
  "stroke",
  "allergy",
  "acs",
  "glucose",
  "asthma",
  "opioid",
  "cpr",
] as const;
export const notesEvent = z.discriminatedUnion("stage", [
  z.strictObject({ stage: z.literal("account"), topic: z.enum(topics), match: z.null() }),
  z.strictObject({
    stage: z.literal("checkout"),
    topic: z.enum(topics),
    match: z.string().regex(/^[a-f0-9]{64}$/),
  }),
]);

export function notesRows(rows: Reading[]) {
  return topics.map((topic, i) => {
    const source = "Field Notes · " + topic.toUpperCase();
    const value = (label: string) =>
      rows.find((x) => x.source === source && x.label === label + " lifetime")?.value;
    return {
      topic,
      day: new Date(Date.UTC(2027, 0, 6 + 7 * i)).toISOString().slice(5, 10),
      comments: value("Comments"),
      dms: value("DMs sent"),
      visits: value("Visits"),
      pdfs: value("PDFs"),
      accounts: value("Registrations"),
      checkouts: value("Checkouts"),
      monthly: value("Monthly"),
      passes: value("Pass"),
      paid: value("Paid"),
    };
  });
}
