import { z } from "zod";

export const channels: Record<string, string> = {
  "resushome-20": "Resuscitationist · Home",
  "resusbooks-20": "Resuscitationist · Books",
  "resusgear-20": "Resuscitationist · Field Kit",
  "nremtbooks-20": "Master the NREMT",
  "ecglabbooks-20": "Mastering Cardiology",
  "theresuscitat-20": "Original links · mixed sources",
  "resusecgvideo-20": "YouTube · ECG pilot",
  "resusinsta-20": "Instagram",
  "resusletter-20": "Resuscitationist · Newsletter",
  "groundexact-20": "GroundExact",
  "captivatehq-20": "Captivate",
  "bjjflow-20": "BJJ Flow",
  "the239guide-20": "The 239",
  "aisignalhq-20": "The AI Signal",
  "riseswfl-20": "Rise SWFL",
  "authorhubhq-20": "AuthorHub",
};
export const placements: Record<string, string> = {
  "resushome-20": "https://www.theresuscitationist.com/",
  "resusbooks-20": "https://www.theresuscitationist.com/books/",
  "resusgear-20": "https://www.theresuscitationist.com/",
  "nremtbooks-20": "https://masterthenremt.com/#books",
  "ecglabbooks-20": "https://www.masteringcardiology.com/books/",
};
export const disclosure = "As an Amazon Associate I earn from qualifying purchases.";
const tag = z.string().refine((t) => Object.hasOwn(channels, t), "Unknown tracking ID");
const asin = z.string().regex(/^[A-Z0-9]{10}$/);
const product = z.object({
  asin,
  title: z.string().trim().min(1).max(120),
  topic: z.string().trim().min(1).max(64),
  tags: z.array(tag).max(16),
  retired: z.boolean(),
});
const count = z.number().int().nonnegative().max(1e9);
export const report = z.object({
  month: z.string().regex(/^20\d\d-(0[1-9]|1[012])$/),
  tag,
  clicks: count,
  ordered: count,
  shipped: count,
  cents: z.number().int().min(-1e10).max(1e10),
});
export type Report = z.infer<typeof report>;
export type Product = z.infer<typeof product>;
export const workspace = z
  .object({ products: z.array(product).max(350), reports: z.array(report).max(3000) })
  .refine(
    (a) =>
      new Set(a.products.map((p) => p.asin)).size === a.products.length &&
      new Set(a.reports.map(key)).size === a.reports.length,
    "Duplicate product or monthly record",
  );
export const snapshot = z.object({ revision: count, payload: workspace.nullable() });
export type Workspace = z.infer<typeof workspace>;
export function key(r: Report) {
  return r.month + "/" + r.tag;
}
export function link(id: string, t: string) {
  return "https://www.amazon.com/dp/" + asin.parse(id) + "?tag=" + tag.parse(t);
}
export function audit(value: string, t: string, products: Product[]) {
  try {
    const u = new URL(value.trim());
    if (
      u.protocol !== "https:" ||
      !["www.amazon.com", "amazon.com"].includes(u.host) ||
      u.username ||
      u.password
    )
      return "Use a direct US Amazon HTTPS link";
    const id = u.pathname.match(/^\/dp\/([A-Z0-9]{10})\/?$/)?.[1];
    if (!id) return "Check product path";
    const tags = u.searchParams.getAll("tag");
    if (tags.length !== 1 || tags[0] !== t) return "Expected one tag • " + t;
    const p = products.find((p) => p.asin === id);
    return !p
      ? "Outside catalog"
      : p.retired
        ? "Retired product"
        : !p.tags.includes(t)
          ? "Review channel fit"
          : "Matches • " + p.title;
  } catch {
    return "Malformed URL";
  }
}
export function totals(a: Report[]) {
  const x = a.reduce(
    (v, r) => ({
      clicks: v.clicks + r.clicks,
      ordered: v.ordered + r.ordered,
      shipped: v.shipped + r.shipped,
      cents: v.cents + r.cents,
    }),
    { clicks: 0, ordered: 0, shipped: 0, cents: 0 },
  );
  return {
    ...x,
    conversion: x.clicks ? x.ordered / x.clicks : null,
    epc: x.clicks ? x.cents / 100 / x.clicks : null,
  };
}
export const csvHeader = "month,tag,clicks,ordered,shipped,commission";
export function parseCsv(value: string) {
  const lines = value.trim().split(/\r?\n/);
  if (lines.shift()?.replace(/^\uFEFF/, "") !== csvHeader || !lines.length || lines.length > 3000)
    throw Error("Use the HQ template with one row per month and ID.");
  const rows = lines.map((l, i) => {
    const fields = l.split(",").map((v) => v.trim());
    const [month, tag, clicks, ordered, shipped, dollars] = fields;
    if (
      fields.length !== 6 ||
      ![clicks, ordered, shipped].every((x) => /^\d+$/.test(x)) ||
      !/^-?\d+(\.\d{1,2})?$/.test(dollars)
    )
      throw Error("Check numbers on line " + (i + 2));
    const parsed = report.safeParse({
      month,
      tag,
      clicks: +clicks,
      ordered: +ordered,
      shipped: +shipped,
      cents: Math.round(+dollars * 100),
    });
    if (!parsed.success) throw Error("Invalid month, ID or amount on line " + (i + 2));
    return parsed.data;
  });
  if (new Set(rows.map(key)).size !== rows.length) throw Error("Duplicate month and ID in import.");
  return rows;
}
const book = "resusbooks-20",
  home = "resushome-20",
  exam = "nremtbooks-20",
  ecg = "ecglabbooks-20",
  gear = "resusgear-20",
  pilot = "resusecgvideo-20";
const items: [string, string, string, string[]][] = [
  [
    "B0HTDCRG5L",
    "Paramedic Exam Mastery · Vol. 1",
    "Airway, trauma & assessment",
    [book, home, exam],
  ],
  [
    "B0HVCK75SB",
    "Paramedic Exam Mastery · Vol. 2",
    "Pediatrics, OB & pharmacology",
    [book, home, exam],
  ],
  ["B0HRSC53RD", "ECG rhythm interpretation", "ECG reference", [book, home, ecg, exam, pilot]],
  ["B0HRSBPYJ6", "ECG workbook · SAVE", "Rhythm practice", [book, home, ecg, exam, pilot]],
  ["B0HRVG3B2H", "ECG rhythm interpretation · Kindle", "ECG reference", [book, home]],
  ["B0HRVM4BJP", "ECG workbook · Kindle", "Rhythm practice", [book, home]],
  ["B0HW4T68GM", "Atlas of ECG/EKG Interpretation", "ECG reference", [book]],
  ["B0HT8GPPJC", "EMT · 2,000 questions", "EMT practice", [book]],
  ["B0HVW86VBG", "EMT · 2,000 questions · Kindle", "EMT practice", [book]],
  ["B0HT2XMPRW", "Paramedic · 2,000 questions", "Paramedic practice", [book, exam]],
  ["B0HVW7MHQ7", "Paramedic · 2,000 questions · Kindle", "Paramedic practice", [book]],
  ["1735825212", "Mastering EKG Rhythm Interpretation", "Original edition", [book]],
  ["B0C2DPTSPH", "Mastering EKG Rhythm Interpretation · Kindle", "Original edition", [book]],
  ["B00QESFO80", "Littmann Classic III", "Assessment lab", [gear]],
  ["B07W6RZW9H", "MEUUT shears", "Student kit", [gear]],
  ["B00WBR89JY", "Raptor Rescue", "Field kit", [gear]],
  ["B0HNTQRHHZ", "The Small-Team AI Workbench", "Practical AI", ["aisignalhq-20"]],
  ["B0HNTJZDN3", "The Thirty-Day New Manager Meeting System", "Management", ["authorhubhq-20"]],
];
export const initial: Workspace = {
  products: items.map(([asin, title, topic, tags]) => ({
    asin,
    title,
    topic,
    tags,
    retired: false,
  })),
  reports: [],
};
