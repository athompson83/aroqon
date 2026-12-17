import { z } from "zod";
export const sources: Record<string, string> = {
  ecg_paper: "YouTube · ECG Paper",
  ecg_measure: "YouTube · Measurements",
  ecg_waves: "YouTube · Intervals",
  community: "Community · ECG",
  lms: "Class assignment",
  worksheet: "Printable worksheet",
  instructor: "Instructor page",
  newsletter: "Newsletter · ECG",
  organic: "Other ECG practice",
  ketorolac: "Medication Minute · Ketorolac",
  hydromorphone: "Medication Minute · Hydromorphone",
  medication: "Pharmacology guide",
  quiz: "YouTube · Rhythm quiz",
};
const source = z.string().refine((k) => Object.hasOwn(sources, k));
const kind = z.enum(["arrival", "answer", "lab", "download"]);
export const medSource = (s: string) => ["ketorolac", "hydromorphone", "medication"].includes(s);
export const practice = z
  .strictObject({ source, kind })
  .refine((e) =>
    medSource(e.source) ? ["arrival", "download"].includes(e.kind) : e.kind !== "download",
  );
export const counts = z.array(
  z.object({
    source,
    kind,
    recent: z.number().int().nonnegative().nullable(),
    previous: z.number().int().nonnegative().nullable(),
  }),
);
export function parseCampaign(headers: Headers, raw: string) {
  if (
    !["https://www.theresuscitationist.com", "https://theresuscitationist.com"].includes(
      headers.get("origin") || "",
    ) ||
    headers.get("sec-fetch-mode") !== "cors" ||
    headers.get("sec-gpc") === "1" ||
    headers.get("dnt") === "1" ||
    !headers.get("content-type")?.startsWith("text/plain") ||
    /bot|spider|scanner|curl|preview|headless|crawler|wget/i.test(
      headers.get("user-agent") || "",
    ) ||
    raw.length > 120
  )
    return null;
  try {
    return practice.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}
