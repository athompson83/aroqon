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
import catalog from "./book-routes.json";
for (const { site, tag } of catalog.routes) {
  if (tag === "ap-lulu-sales") continue;
  const tags = (sites[site] ??= []);
  if (!tags.includes(tag)) tags.push(tag);
}
export const positions = {
  ...{
    "ap-nr-atlas": "EMS · Direct gallery",
    "ap-nr-feature": "EMS · Study books feature",
    "ap-nr-topics": "EMS · Topic links",
    "ap-nr-ig1": "EMS · Instagram · Flow",
    "ap-nr-ig2": "EMS · Instagram · Movement",
    "ap-nr-ig3": "EMS · Instagram · Signals",
    "ap-nr-tt1": "EMS · TikTok · Flow",
    "ap-nr-tt2": "EMS · TikTok · Movement",
    "ap-nr-tt3": "EMS · TikTok · Signals",
    "ap-nr-fb1": "EMS · Facebook · Flow",
    "ap-nr-fb2": "EMS · Facebook · Movement",
    "ap-nr-fb3": "EMS · Facebook · Signals",
    "ap-nr-yt1": "EMS · The Resuscitationist Short",
    "ap-rn-atlas": "Nursing · Direct gallery",
    "ap-rn-feature": "Nursing · Study resources feature",
    "ap-rn-topics": "Nursing · Topic links",
    "ap-rn-ig1": "Nursing · Instagram · Flow",
    "ap-rn-ig2": "Nursing · Instagram · Movement",
    "ap-rn-ig3": "Nursing · Instagram · Signals",
    "ap-rn-tt1": "Nursing · TikTok · Flow",
    "ap-rn-tt2": "Nursing · TikTok · Movement",
    "ap-rn-tt3": "Nursing · TikTok · Signals",
    "ap-rn-fb1": "Nursing · Facebook · Flow",
    "ap-rn-fb2": "Nursing · Facebook · Movement",
    "ap-rn-fb3": "Nursing · Facebook · Signals",
    "ap-rn-yt1": "Nursing · NCLEX-RN YouTube Community",
    "ap-nr-yt2": "EMS · MasterTheNREMT YouTube Community",
    "ap-lulu-sales": "Lulu · Unattributed sales",
  },
  "nr-shelf": "Exam bookshelf",
  "nr-preview": "Exam book preview",
  "nr-practice": "Practice results",
  "emt-results": "EMT results guide",
  "medic-cases": "Paramedic cases",
  "video-exam": "Exam video library",
  "video-ecg": "ECG video library",
  "ecg-home": "Cardiology home",
  "ecg-shelf": "ECG bookshelf",
  "ecg-lab": "ECG Lab",
  "ecg-learn": "ECG lessons",
  "ecg-preview": "ECG preview",
  "tr-home": "Resuscitationist home",
  "tr-shelf": "Clinical bookshelf",
  "tr-preview": "Clinical preview",
  "family-bible": "Bible coloring sample",
  "rn-rhythm": "Nursing rhythm guide",
};
const slot = z.enum([
  "ap-nr-atlas",
  "ap-nr-feature",
  "ap-nr-topics",
  "ap-nr-ig1",
  "ap-nr-ig2",
  "ap-nr-ig3",
  "ap-nr-tt1",
  "ap-nr-tt2",
  "ap-nr-tt3",
  "ap-nr-fb1",
  "ap-nr-fb2",
  "ap-nr-fb3",
  "ap-nr-yt1",
  "ap-rn-atlas",
  "ap-rn-feature",
  "ap-rn-topics",
  "ap-rn-ig1",
  "ap-rn-ig2",
  "ap-rn-ig3",
  "ap-rn-tt1",
  "ap-rn-tt2",
  "ap-rn-tt3",
  "ap-rn-fb1",
  "ap-rn-fb2",
  "ap-rn-fb3",
  "ap-rn-yt1",
  "ap-nr-yt2",
  "ap-lulu-sales",
  "nr-shelf",
  "nr-preview",
  "nr-practice",
  "emt-results",
  "medic-cases",
  "video-exam",
  "video-ecg",
  "ecg-home",
  "ecg-shelf",
  "ecg-lab",
  "ecg-learn",
  "ecg-preview",
  "tr-home",
  "tr-shelf",
  "tr-preview",
  "family-bible",
  "rn-rhythm",
]);
export const event = z.strictObject({
  tag: z.string().max(32),
  asin: z.string().regex(/^[A-Z0-9]{10}$/),
  kind: z.enum(["view", "click", "preview", "reader_click", "card_click"]),
  placement: slot.optional(),
});
export const rollup = z.array(
  z.object({
    tag: z.string(),
    asin: z.string(),
    month: z.string(),
    views: z.number(),
    clicks: z.number(),
    detail: z
      .array(
        z.object({
          day: z.iso.date(),
          placement: slot,
          views: z.number(),
          clicks: z.number(),
        }),
      )
      .optional(),
  }),
);
export type Activity = z.infer<typeof rollup>;
export function permitted(origin: string) {
  if (origin === "https://authorhub-amber.vercel.app") return sites["authorhub-amber.vercel.app"];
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
    if (!["view", "click"].includes(parsed.data.kind) && !/^ap-(nr|rn)-/.test(tag)) return null;
    const routes = catalog.routes.filter((r) => r.tag === tag);
    if (routes.length)
      return routes.some((r) => r.placement === placement && r.skus.includes(parsed.data.asin))
        ? parsed.data
        : null;
    if (
      placement &&
      !["ecg-lab", "ecg-learn", "emt-results", "medic-cases", "video-ecg", "video-exam"].includes(
        placement,
      )
    )
      return null;
    if (placement && tag !== (placement.startsWith("ecg-") ? "arqecgbooks-20" : "arqnremtbooks-20"))
      return null;
    return parsed.data;
  } catch {
    return null;
  }
}
