import { z } from "zod";
import type { Activity } from "./infrastructure";

const mc = "masteringcardiology",
  ems = "master-the-nremt";
const mcChannels = ["direct", "owned", "other"] as const;

// Validate the sender separately from the named referring site. The sender
// comes only from a verified request origin, never a parameter in the body.
const home = z.strictObject({
  v: z.literal(5),
  kind: z.enum(["home_view", "quiz_start", "nremt_sample"]),
  channel: z.enum(mcChannels),
});
const entry = z.strictObject({
  v: z.literal(5),
  kind: z.literal("quiz_arrival"),
  channel: z.enum(["masterthenremt", "theresuscitationist"]),
});
const outbound = z.strictObject({
  v: z.literal(5),
  kind: z.literal("quiz_link"),
  channel: z.literal("masterthenremt"),
});
const sample = z.strictObject({
  v: z.literal(5),
  kind: z.literal("sample_arrival"),
  channel: z.literal(mc),
});
const cardio = z.union([home, entry]),
  nremt = z.union([outbound, sample]);
export function studyEvent(origin: string | null, value: unknown) {
  const schema = /^https:\/\/(www\.)?masteringcardiology\.com$/.test(origin ?? "")
    ? cardio
    : /^https:\/\/(www\.)?masterthenremt\.com$/.test(origin ?? "")
      ? nremt
      : null;
  if (!schema) return null;
  const data = schema.safeParse(value);
  return data.success ? data.data : null;
}

export function studyResults(events: Activity) {
  const count = (site: string, kind: string, channel?: string) =>
    events
      .filter(
        (e) => e.site === site && e.kind === "study." + kind && (!channel || e.channel === channel),
      )
      .reduce((n, e) => n + e.hits, 0);
  const home = mcChannels.map((channel) => {
    const loads = count(mc, "home_view", channel);
    const clicks = count(mc, "quiz_start", channel);
    return {
      channel,
      loads,
      clicks,
      rate: loads && clicks <= loads ? (clicks * 100) / loads : null,
    };
  });
  return {
    home,
    links: [
      {
        from: "Mastering Cardiology",
        to: "NREMT sample",
        clicks: count(mc, "nremt_sample"),
        arrivals: count(ems, "sample_arrival", mc),
      },
      {
        from: "Master The NREMT",
        to: "Rhythm quiz",
        clicks: count(ems, "quiz_link", "masterthenremt"),
        arrivals: count(mc, "quiz_arrival", "masterthenremt"),
      },
      {
        from: "The Resuscitationist",
        to: "Rhythm quiz",
        clicks: null,
        arrivals: count(mc, "quiz_arrival", "theresuscitationist"),
      },
    ],
  };
}
