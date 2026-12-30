import { z } from "zod";
export const sites: Record<string, string[]> = {
  "theresuscitationist.com": [
    "arqresusbooks-20",
    "arqresusgear-20",
    "arqstudyyt-20",
    "resusbooks-20",
    "resushome-20",
    "resusgear-20",
    "resusstudyyt-20",
  ],
  "masterthenremt.com": ["arqnremtbooks-20", "arqnremtkit-20", "nremtbooks-20", "nremtkit-20"],
  "masteringcardiology.com": ["arqecgbooks-20", "arqecgtools-20", "ecglabbooks-20", "ecgtools-20"],
};
export const positions = {
  "ecg-lab": "ECG Lab",
  "ecg-learn": "ECG lessons",
  "emt-results": "EMT results guide",
  "medic-cases": "Paramedic cases",
  "video-ecg": "ECG video library",
  "video-exam": "Exam video library",
};
const slot = z.enum(["ecg-lab", "ecg-learn", "emt-results", "medic-cases", "video-ecg", "video-exam"]);
export const event = z.strictObject({
  tag: z.string().max(32),
  asin: z.string().regex(/^[A-Z0-9]{10}$/),
  kind: z.enum(["view", "click"]),
  placement: slot.optional(),
});
export const rollup = z.array(
  z.object({
    tag: z.string(),
    asin: z.string(),
    month: z.string(),
    views: z.number(),
    clicks: z.number(),
    detail: z.array(z.object({
      day: z.iso.date(), placement: slot, views: z.number(), clicks: z.number(),
    })).optional(),
  }),
);
export type Activity = z.infer<typeof rollup>;
export function permitted(origin: string) {
  if (!/^https:\/\/(www\.)?[a-z0-9]+\.com$/.test(origin)) return [];
  const domain = origin.replace(/^https:\/\/(www\.)?/, "");
  return Object.hasOwn(sites, domain) ? sites[domain] : [];
}
export function validate(h: Headers, raw: string) {
  const origin = h.get("origin") || "";
  if (
    !h.get("content-type")?.startsWith("text/plain") ||
    h.get("sec-fetch-mode") !== "cors" ||
    /bot|spider|crawler|headless|preview|scanner|curl|wget/i.test(h.get("user-agent") || "") ||
    h.get("sec-gpc") === "1" ||
    h.get("dnt") === "1" ||
    raw.length > 150
  )
    return null;
  try {
    const parsed = event.safeParse(JSON.parse(raw));
    if (!parsed.success || !permitted(origin).includes(parsed.data.tag)) return null;
    const { placement, tag } = parsed.data;
    if (placement && tag !== (placement.startsWith("ecg-") ? "arqecgbooks-20" : "arqnremtbooks-20")) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
