import { z } from "zod";
import { pulse, reach } from "./reach";

export const properties = {
  "the-resuscitationist": "The Resuscitationist",
  masteringcardiology: "Mastering Cardiology",
  "master-the-nremt": "Master The NREMT",
  "scrubs-and-shears": "Scrubs & Shears",
};
export const pages = [
  "/",
  "/books",
  "/weekly",
  "/electrocardiopedia",
  "/ecg-practice",
  "/ecg",
  "/study-tools",
  "/podcasts",
  "/podcasts/handoff",
  "/handoff",
  "/research",
  "/videos",
  "/subscribe",
  "/newsletter-archive",
  "/instructors",
  "/medications",
  "/student-kit",
  "/night-shift",
  "/emt-exam-prep",
  "/aemt-exam-prep",
  "/paramedic-exam-prep",
  "/emt-exam-stopped-at-70",
  "/emt-practice-test-review",
  "/ems-study-handouts",
  "/nremt-exam-guide",
  "/emt-primary-assessment",
  "/paramedic-clinical-judgment",
  "/3d-anatomy-lab",
  "/pricing",
  "/credits",
  "/about",
  "/privacy",
  "/terms",
  "/learn",
  "/courses",
  "/practice",
  "/library",
  "/rhythms",
  "/gear",
  "/cases",
  "/calculators",
  "/topics",
  "/classes",
  "/resources",
  "/contact",
  "/faq",
  "/bookstore",
  "/shop",
  "/quiz",
  "/exam-prep",
  "/textbooks",
  "/course",
  "/blog",
  "/lessons",
  "/study-guides.html",
  "/pharmacology.html",
  "/nclex-practice.html",
  "/guide-clinical-judgment.html",
  "/guide-infection-prevention.html",
  "/guide-medication-safety.html",
  "/guide-heart-failure.html",
  "/guide-stroke-recognition.html",
  "/guide-sepsis.html",
  "/guide-hypoglycemia.html",
  "/guide-maternal-warning-signs.html",
  "/guide-teach-back.html",
  "/guide-mental-health.html",
  "/drug-metoprolol.html",
  "/drug-lisinopril.html",
  "/drug-furosemide.html",
  "/drug-warfarin.html",
  "/drug-heparin.html",
  "/drug-insulin-glargine.html",
  "/drug-albuterol.html",
  "/drug-prednisone.html",
  "/drug-morphine.html",
  "/drug-naloxone.html",
  "/drug-acetaminophen.html",
  "/drug-ondansetron.html",
] as const;
// Only a coarse distance between active Eastern dates crosses the network.
// -1 = storage blocked, 0 = already seen today, 28 = 28+ days, 29 = first seen.
export const signal = z
  .object({
    v: z.literal(2),
    kind: z.enum(["view", "engaged", "newsletter", "amazon", "lulu"]),
    channel: z.enum([...pulse.shape.channel.options, "newsletter"]),
    page: z.enum([...pages, "other"]),
    gap: z.number().int().min(-1).max(29),
  })
  .strict();
type Report = z.infer<typeof reach>["reports"][number];
export const epoch = (day: string) => Date.parse(day) / 86400000;
export const sourceFor = (site: string) => "Audience · " + site;
export function keys(s: z.infer<typeof signal>) {
  const out: string[] = [];
  if (s.kind === "view") {
    out.push("views", "page " + s.page, "via " + s.channel);
    if (s.gap === -1) out.push("unknown");
    if (s.gap > 0) out.push("visit " + s.gap);
  } else if (s.kind === "engaged") {
    if (s.gap > 0) out.push("active " + s.gap);
  } else out.push(s.kind);
  return out;
}
// Reuse a fixed 32-day ring per series. HQ returns the latest reading per label.
export const prefix = (date: string) => (epoch(date) % 32) + "|";
export function summarize(rows: Report[], site: string, end: string, days: number) {
  let visitors = 0,
    engaged = 0,
    fresh = 0,
    views = 0,
    unknown = 0,
    newsletter = 0,
    books = 0;
  const channels = new Map<string, number>(),
    paths = new Map<string, number>(),
    seen = new Set<string>();
  const results = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const offset = days - 1 + epoch(r.day) - epoch(end);
    if (offset < 0 || offset >= days) continue;
    if (r.source === "Outcomes · " + site) {
      if (!r.label.endsWith(" · " + r.day.slice(5))) continue;
      const name = r.label.split(" · ")[0];
      if (name !== "Net revenue USD" && (!Number.isSafeInteger(r.value) || r.value < 0)) continue;
      const values = results.get(name) ?? new Map<string, number>();
      values.set(r.day, r.value);
      results.set(name, values);
    }
    if (
      r.source !== sourceFor(site) ||
      !r.label.startsWith(prefix(r.day)) ||
      r.value < 0 ||
      !Number.isSafeInteger(r.value)
    )
      continue;
    const [type, key] = r.label.split("|")[1].split(" ");
    const n = r.value;
    // The previous active day must be outside this window. Count only the
    // first qualifying observation for each browser within it.
    if (type === "visit" && Number(key) > offset) {
      visitors += n;
      if (key === "29") fresh += n;
    }
    if (type === "active" && Number(key) > offset) engaged += n;
    if (type === "views") {
      views += n;
      seen.add(r.day);
    }
    if (type === "unknown") unknown += n;
    if (type === "newsletter") newsletter += n;
    if (type === "amazon" || type === "lulu") books += n;
    if (type === "via") channels.set(key, (channels.get(key) ?? 0) + n);
    if (type === "page") paths.set(key, (paths.get(key) ?? 0) + n);
  }
  function total(name: string) {
    const series = results.get(name);
    return series?.size === days ? [...series.values()].reduce((a, b) => a + b, 0) : null;
  }
  const subs = total("Subscriptions"),
    orders = total("Book orders"),
    usd = total("Net revenue USD");
  const per = (n: number | null, m: number) =>
    visitors && n !== null && seen.size === days ? (n * m) / visitors : null;
  const rank = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);
  return {
    visitors,
    engaged,
    fresh,
    returning: visitors - fresh,
    unknown,
    views,
    newsletter,
    books,
    subs,
    orders,
    usd,
    signupRate: per(subs, 100),
    orderRate: per(orders, 100),
    rpm: per(usd, 1000),
    channels: rank(channels),
    paths: rank(paths),
    observed: seen.size,
  };
}
