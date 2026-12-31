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
for(const {site,tag} of catalog.routes) {
  const tags = sites[site] ??= [];
  if(!tags.includes(tag)) tags.push(tag);
}
export const positions = {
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
  "rn-rhythm": "Nursing rhythm guide"
};
const slot = z.enum(["nr-shelf", "nr-preview", "nr-practice", "emt-results", "medic-cases", "video-exam", "video-ecg", "ecg-home", "ecg-shelf", "ecg-lab", "ecg-learn", "ecg-preview", "tr-home", "tr-shelf", "tr-preview", "family-bible", "rn-rhythm"]);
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
  if (origin==="https://authorhub-amber.vercel.app") return sites["authorhub-amber.vercel.app"];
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
    const routes=catalog.routes.filter(r=>r.tag===tag);
    if(routes.length) return routes.some(r=>r.placement===placement && r.skus.includes(parsed.data.asin)) ? parsed.data : null;
    if(placement && !["ecg-lab","ecg-learn","emt-results","medic-cases","video-ecg","video-exam"].includes(placement)) return null;
    if (placement && tag !== (placement.startsWith("ecg-") ? "arqecgbooks-20" : "arqnremtbooks-20")) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
