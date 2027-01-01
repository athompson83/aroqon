import { z } from "zod";
import type { Activity } from "./affiliate-events";

export const rollover: Record<string, string> = {
  "ecgtools-20": "arqecgtools-20",
  "ecglabbooks-20": "arqecgbooks-20",
  "nremtkit-20": "arqnremtkit-20",
  "nremtbooks-20": "arqnremtbooks-20",
  "resusgear-20": "arqresusgear-20",
  "resusbooks-20": "arqresusbooks-20",
  "resusstudyyt-20": "arqstudyyt-20",
  "resusecgvideo-20": "arqstudyyt-20",
  "resushome-20": "arqresusgear-20",
};
export const currentTags = (tags: string[]) => [...new Set(tags.map((t) => rollover[t] ?? t))];
export const channels: Record<string, string> = {
  "arqrnrhythm-20": "Scrubs & Shears · Rhythm guide",
  "arqahbible-20": "AuthorHub · Parent guide",
  "arqnrshelf-20": "Exam bookshelf",
  "arqnrpreview-20": "Exam book preview",
  "arqnrpractice-20": "Practice results",
  "arqnremtresult-20": "EMT results guide",
  "arqnrmedcase-20": "Paramedic cases",
  "arqnrvidexam-20": "Exam video library",
  "arqnrvidecg-20": "ECG video library",
  "arqecghome-20": "Cardiology home",
  "arqecgshelf-20": "ECG bookshelf",
  "arqecglab-20": "ECG Lab",
  "arqecglesson-20": "ECG lessons",
  "arqecgpreview-20": "ECG preview",
  "arqtrhome-20": "Resuscitationist home",
  "arqtrshelf-20": "Clinical bookshelf",
  "arqtrpreview-20": "Clinical preview",
  "arqecgtools-20": "Mastering Cardiology · Paper practice",
  "arqecgbooks-20": "Mastering Cardiology",
  "arqnremtkit-20": "Master the NREMT · Student kit",
  "arqnremtbooks-20": "Master the NREMT",
  "arqresusgear-20": "Resuscitationist · Field Kit",
  "arqresusbooks-20": "Resuscitationist · Books",
  "arqstudyyt-20": "YouTube · Books and study tools",
  "ecgtools-20": "Historical · Mastering Cardiology · Paper practice",
  "nremtkit-20": "Historical · Master the NREMT · Student kit",
  "resusstudyyt-20": "Historical · YouTube · Study tools",
  "resushome-20": "Historical · Resuscitationist · Home",
  "resusbooks-20": "Historical · Resuscitationist · Books",
  "resusgear-20": "Historical · Resuscitationist · Field Kit",
  "nremtbooks-20": "Historical · Master the NREMT",
  "ecglabbooks-20": "Historical · Mastering Cardiology",
  "theresuscitat-20": "Historical · Original links · mixed sources",
  "resusecgvideo-20": "Historical · YouTube · ECG pilot",
  "resusinsta-20": "Historical · Instagram",
  "resusletter-20": "Historical · Resuscitationist · Newsletter",
  "groundexact-20": "Historical · GroundExact",
  "captivatehq-20": "Historical · Captivate",
  "bjjflow-20": "Historical · BJJ Flow",
  "the239guide-20": "Historical · The 239",
  "aisignalhq-20": "Historical · The AI Signal",
  "riseswfl-20": "Historical · Rise SWFL",
  "authorhubhq-20": "Historical · AuthorHub",
};
export const placements: Record<string, string> = {
  "arqrnrhythm-20": "https://scrubsandshears.com/guide-heart-rhythm.html",
  "arqahbible-20": "https://authorhub-amber.vercel.app/family-books/",
  "arqnrshelf-20": "https://masterthenremt.com/#books",
  "arqnrpreview-20": "https://masterthenremt.com/#books",
  "arqnrpractice-20": "https://masterthenremt.com/#experience",
  "arqnremtresult-20": "https://masterthenremt.com/emt-exam-stopped-at-70",
  "arqnrmedcase-20": "https://masterthenremt.com/paramedic-clinical-judgment",
  "arqnrvidexam-20": "https://masterthenremt.com/videos",
  "arqnrvidecg-20": "https://masterthenremt.com/videos",
  "arqecghome-20": "https://masteringcardiology.com/",
  "arqecgshelf-20": "https://masteringcardiology.com/books/",
  "arqecglab-20": "https://masteringcardiology.com/ecg/",
  "arqecglesson-20": "https://masteringcardiology.com/learn/",
  "arqecgpreview-20": "https://masteringcardiology.com/books/",
  "arqtrhome-20": "https://theresuscitationist.com/",
  "arqtrshelf-20": "https://theresuscitationist.com/books/",
  "arqtrpreview-20": "https://theresuscitationist.com/books/",
  "arqecgtools-20": "https://www.masteringcardiology.com/books/",
  "arqecgbooks-20": "https://www.masteringcardiology.com/books/",
  "arqnremtkit-20": "https://masterthenremt.com/#student-resources",
  "arqnremtbooks-20": "https://masterthenremt.com/#books",
  "arqresusgear-20": "https://www.theresuscitationist.com/",
  "arqresusbooks-20": "https://www.theresuscitationist.com/books/",
  "arqstudyyt-20": "https://www.theresuscitationist.com/study-tools/?from=youtube",
  "ecgtools-20": "https://www.masteringcardiology.com/books/",
  "nremtkit-20": "https://masterthenremt.com/#student-resources",
  "resusstudyyt-20": "https://www.theresuscitationist.com/study-tools/?from=youtube",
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
  .object({
    amazonWeeks: z
      .array(
        report
          .omit({ month: true, tag: true })
          .extend({
            start: z.iso.date(),
            through: z.iso.date(),
            tag: tag.optional(),
          })
          .refine((row) => {
            const start = Date.parse(row.start);
            const days = (Date.parse(row.through) - start) / 86400000;
            return (
              row.start >= "2026-12-31" &&
              (row.start === "2026-12-31" || new Date(start).getUTCDay() === 1) &&
              days >= 0 &&
              days < (row.start === "2026-12-31" ? 4 : 7)
            );
          }),
      )
      .max(1500)
      .refine(
        (rows) => new Set(rows.map((r) => r.start + "/" + (r.tag ?? ""))).size === rows.length,
      )
      .optional(),
    amazonStore: z
      .record(
        report.shape.month,
        report.omit({ month: true, tag: true }).extend({
          through: z.iso.date(),
          filteredClicks: z
            .array(
              z.object({
                tag,
                clicks: count,
                tableClicks: count.optional(),
              }),
            )
            .max(50)
            .optional(),
        }),
      )
      .refine((rows) =>
        Object.entries(rows).every(([month, row]) => row.through.startsWith(month + "-")),
      )
      .optional(),
    royalties: z
      .record(z.string().regex(/^20\d\d-(0[1-9]|1[012])$/), z.number().int().min(-1e10).max(1e10))
      .optional(),
    products: z.array(product).max(350),
    reports: z.array(report).max(3000),
  })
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
        : !p.tags.includes(t) && !currentTags(p.tags).includes(t)
          ? "Review channel fit"
          : "Matches • " + p.title;
  } catch {
    return "Malformed URL";
  }
}
export function totals(a: Pick<Report, "clicks" | "ordered" | "shipped" | "cents">[]) {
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

// A review checkpoint, not a significance test. Keep historical IDs separate
// even when their replacement points to the same page.
export const reviewViews = 100;
function siteTotals(rows: Activity) {
  if (!rows.length) return null;
  let views = 0;
  let clicks = 0;
  for (const row of rows) {
    views += row.views;
    clicks += row.clicks;
  }
  return { views, clicks, rate: views ? clicks / views : null };
}

const reviewOrder = { zero: 0, decline: 1, gathering: 2, measured: 3, missing: 4, archive: 5 };
export function placementReview(activity: Activity | null, tags: string[], month: string) {
  const [year, m] = month.split("-").map(Number);
  const previousMonth = m === 1 ? year - 1 + "-12" : year + "-" + String(m - 1).padStart(2, "0");
  const byTag = new Map<string, Activity>();
  for (const row of activity ?? []) {
    if (row.month !== month && row.month !== previousMonth) continue;
    const records = byTag.get(row.tag) ?? [];
    records.push(row);
    byTag.set(row.tag, records);
  }
  return Array.from(new Set(tags), (tag) => {
    const rows = byTag.get(tag) ?? [];
    const current = siteTotals(rows.filter((r) => r.month === month));
    const previous = siteTotals(rows.filter((r) => r.month === previousMonth));
    let state: keyof typeof reviewOrder;
    if (!tag.startsWith("arq")) state = "archive";
    else if (!current || !current.views) state = "missing";
    else if (current.views < reviewViews) state = "gathering";
    else if (!current.clicks) state = "zero";
    else if (
      previous &&
      previous.views >= reviewViews &&
      current.clicks * previous.views < previous.clicks * current.views
    )
      state = "decline";
    else state = "measured";
    return { tag, current, previous, state };
  }).sort(
    (a, b) =>
      reviewOrder[a.state] - reviewOrder[b.state] ||
      (a.current?.rate ?? Infinity) - (b.current?.rate ?? Infinity) ||
      (b.current?.views ?? 0) - (a.current?.views ?? 0),
  );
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
  [
    "B011NT5HIQ",
    "EMI ECG calipers",
    "Interval practice",
    ["ecgtools-20", "resusgear-20", "resusstudyyt-20"],
  ],
  [
    "1423251490",
    "QuickStudy ECG guide",
    "Rhythm reference",
    ["ecgtools-20", "resusgear-20", "resusstudyyt-20"],
  ],
  [
    "1423251385",
    "QuickStudy anatomy flash cards",
    "Anatomy review",
    ["nremtkit-20", "resusgear-20", "resusstudyyt-20"],
  ],
  [
    "B0CW36HY19",
    "Stethoscope name tag",
    "Assessment lab",
    ["nremtkit-20", "resusgear-20", "resusstudyyt-20"],
  ],
  [
    "B0CWSB1N8F",
    "Rite in the Rain pocket notebooks · 3 pack",
    "Study notes",
    ["nremtkit-20", "resusgear-20", "resusstudyyt-20"],
  ],
  [
    "B07N1G7179",
    "LED penlights · 2 pack",
    "Skills lab",
    ["nremtkit-20", "resusgear-20", "resusstudyyt-20"],
  ],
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

export const pilotVideos = [
  ["Paced rhythms", "Whguq_KCphA"],
  ["AV blocks", "nCZI_NY501Q"],
  ["Junctional rhythms", "wpEo-74eHbI"],
  ["Sinus rhythms", "vK0XgMIYAqs"],
  ["Atrial rhythms", "FtGiphQBuaI"],
];
export const drafts: [string, string, string, string][] = [
  [
    "resusstudyyt-20",
    "Before paramedic school, what can wait?",
    "Lay out the required list beside three piles. Label them issued, borrow and buy. Show a paper study log and a borrowed scope. End with the one item your actual program required that surprised you.",
    "Check the current list and conceal personal details.",
  ],
  [
    "resusstudyyt-20",
    "Can you tell two stethoscopes apart?",
    "Have a partner label two scopes A and B. Use the same simulator, eartip fit and room for both, then reveal the models. Compare comfort and handling. Say when a loaner does the job.",
    "Record the actual trial. Leave out claims of diagnostic superiority.",
  ],
  [
    "resusstudyyt-20",
    "Can a student kit come in under $100?",
    "Start with what the lab provides. Build a minimum kit from the remaining requirements and total a dated receipt on screen. Name the first item you would remove if the total goes over.",
    "Show the actual total and date. Keep retail prices out of affiliate copy.",
  ],
  [
    "resusstudyyt-20",
    "What do premium shears buy you?",
    "Compare basic and folding shears on the same scrap fabric at a workbench. Show the grip, how each fits in a pocket and how much storage space it takes. Let viewers see the result before giving your verdict.",
    "Use safe bench footage and equipment you have actually tested.",
  ],
  [
    "resusstudyyt-20",
    "What earns a place in my shift bag?",
    "Use your actual bag away from work. Separate issued gear from personal extras. For each extra, explain the last time it earned its space and which item you would leave home.",
    "Show no patient notes, restricted items, identifiers or agency endorsements.",
  ],
  [
    "resusinsta-20",
    "A strip, a pencil and 30 seconds",
    "Pause before the answer. Mark two beats on the edge of a sheet of paper and slide the marks along the strip. Does the spacing stay the same? Try another example in the free ECG practice section at theresuscitationist.com.",
    "Pair with a worked strip. Use the free page in the story.",
  ],
  [
    "resusletter-20",
    "What did you guess correctly?",
    "Choose three questions you got right but guessed on. Write one sentence explaining what ruled out your second choice. Tomorrow, try a different question on each topic before looking at your notes.",
    "Send readers to free practice. Keep purchase options on the public page.",
  ],
  [
    "captivatehq-20",
    "Can you hear the upgrade?",
    "Record 20 seconds in your normal workspace. Move closer, turn off a noisy fan and repeat the same paragraph. Match playback levels and listen with your eyes closed. If the second take solves the problem, keep your current microphone.",
    "Record the real comparison before recommending equipment.",
  ],
  [
    "groundexact-20",
    "Before ordering fence materials",
    "Mark corners and gates on a sketch. Measure each straight run separately and write down the gate widths. Check the result against the panel size you can actually buy. Borrow a tape or measuring wheel for a single project.",
    "Show after the complete calculator result. Keep bulk materials local.",
  ],
  [
    "bjjflow-20",
    "Your first class",
    "Ask the gym whether the class is gi or no-gi, whether it has a loaner program and which colors it permits. Pack a water bottle, clean training clothes and a separate bag for used gear. Wait until after class to decide what fits.",
    "Use a public web article. Keep the mobile app clear.",
  ],
  [
    "the239guide-20",
    "Packing light for a mangrove paddle",
    "Check the outfitter’s included gear before packing. Put your keys and phone in a dry bag and test the seal with a paper towel at home. Borrow a pair of binoculars before investing in your own. Leave room for water and sun protection.",
    "Tie to a specific local outing and confirm rental inclusions.",
  ],
  [
    "aisignalhq-20",
    "Is the AI pilot worth your time?",
    "Time five routine tasks. Repeat with a tool and include setup, checking and corrections. Compare the total minutes and errors. If the review takes longer than the work it replaces, keep the original process.",
    "Use a free worksheet first. If relevant, disclose authorship of The Small-Team AI Workbench.",
  ],
  [
    "riseswfl-20",
    "Before buying another filter",
    "Photograph the existing label, note the size printed on the frame and check the equipment manual. Compare the next replacement with your notes before opening the package. Keep the photo with your maintenance record.",
    "Separate homeowner article only. Never interrupt a service request.",
  ],
  [
    "authorhubhq-20",
    "A low-cost print proof",
    "Print the busiest page, the first chapter opening and a page with a table at actual size. Check the inner margins with a ruler, then read the smallest text in ordinary room light. Mark every issue before ordering a bound proof.",
    "Offer this on the public site, outside manuscripts and exports.",
  ],
  [
    "resusgear-20",
    "What your first lab actually needs",
    "Check the program equipment list and ask what is supplied. Borrow a stethoscope to compare fit and comfort. Start with basic shears if required. Instructors can demonstrate with the same student kit and a printed case. Skip upgrades until you can name a problem they solve.",
    "Never imply an employer requires a specific brand.",
  ],
];

const trackingColumns = [
  "Tracking ID",
  "Clicks",
  "Indirect Items Ordered",
  "Direct Items Ordered",
  "Items Ordered",
  "Product Conversion Rate",
  "Ordered Revenue",
  "Direct Conversion Rate",
  "Commission Rate",
  "Items Shipped",
  "Items Returned",
  "Items Shipped Revenue",
  "Items Shipped Earnings",
  "Items Returned Revenue",
  "Items Returned Earnings",
  "Total Earnings",
  "Bonus",
];
export function amazonPreview(value: string, month: string) {
  if (!value.trim() || value.length > 200000)
    throw Error("Paste one Amazon US Tracking ID table with its headers.");
  // Newlines inside cells vary between browsers. Require the full column order before reading any numbers.
  const source = value.trim().replace(/\s+/g, " ");
  const header = trackingColumns.join(" ");
  if (!source.startsWith(header + " "))
    throw Error("Use the 17-column US Tracking ID table including its header and Bonus column.");
  const cells = source.slice(header.length).trim().split(" ");
  const lines = [csvHeader],
    skipped: string[] = [];
  if (cells.length % trackingColumns.length)
    throw Error("Copy complete rows only. Leave out page numbers and footnotes.");
  const norm = (v: string) => (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v) ? v.replaceAll(",", "") : v);
  for (let i = 0; i < cells.length; i += trackingColumns.length) {
    const row = cells.slice(i, i + trackingColumns.length),
      id = row[0];
    if (id === "Other") {
      skipped.push("Other · Amazon did not assign a tracking ID");
      continue;
    }
    if (!Object.hasOwn(channels, id)) throw Error("Unknown tracking ID in row " + (i / 17 + 1));
    const values = [row[1], row[4], row[9], row[15]];
    if (values.some((v) => /^[-–—]$/.test(v))) {
      skipped.push(id + " · Amazon withheld one or more totals");
      continue;
    }
    const usd = values[3];
    if (!/^-?\$-?[\d,]+\.\d\d$/.test(usd))
      throw Error("Check the Total Earnings column. Only US dollars are supported.");
    lines.push([month, id, ...values.slice(0, 3).map(norm), norm(usd.replace("$", ""))].join(","));
  }
  const csv = lines.join("\n");
  return { csv: lines.length > 1 ? csv : "", rows: lines.length > 1 ? parseCsv(csv) : [], skipped };
}
