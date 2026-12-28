import { z } from "zod";
import type { Metric } from "./hq-types";

export const MILESTONES = [
  {
    key: "ein",
    title: "Employer identification number",
    detail:
      "Obtain an EIN directly from the IRS. Track completion only; never store the EIN or SSN here.",
    url: "https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number",
    link: "IRS EIN Assistant",
  },
  {
    key: "agreement",
    title: "Operating agreement",
    detail: "Prepare and retain the signed company operating agreement in your private records.",
    url: "/files",
    link: "HQ Files",
  },
  {
    key: "bank",
    title: "Business banking",
    detail:
      "Establish separate business banking and reconcile deposits before changing payout instructions.",
    url: "/todo",
    link: "HQ To-do",
  },
  {
    key: "bookkeeping",
    title: "Bookkeeping and tax",
    detail: "Set up separate books, expense categories and a tax calendar with qualified advice.",
    url: "/reports",
    link: "Reports",
  },
  {
    key: "merchant",
    title: "Merchant and payout accounts",
    detail:
      "Review legal entity, bank and tax records with each provider. Existing payments remain unchanged until deliberately updated.",
    url: "https://dashboard.stripe.com/",
    link: "Stripe dashboard",
  },
  {
    key: "names",
    title: "Trade names and brands",
    detail: "Review which names require registrations before doing business under them.",
    url: "https://dos.fl.gov/sunbiz/start-business/efile/fl-fictitious-name-registration/",
    link: "Florida fictitious names",
  },
  {
    key: "insurance",
    title: "Risk and insurance",
    detail:
      "Review relevant coverage, contracts and legal obligations for the business and products.",
    url: "/todo",
    link: "HQ To-do",
  },
  {
    key: "records",
    title: "Company records",
    detail:
      "Keep filing receipts, agreements, policy documents and compliance evidence in private storage.",
    url: "/files",
    link: "HQ Files",
  },
] as const;

const keys = MILESTONES.map((row) => row.key) as (typeof MILESTONES)[number]["key"][];
const milestoneKey = z.enum(keys);
const date = z.union([z.iso.date(), z.literal("")]);
const year = z.union([z.number().int().min(1900).max(9998), z.null()]);
const milestone = z.strictObject({
  key: milestoneKey,
  status: z.enum(["not_reviewed", "in_progress", "done"]),
  dueOn: date,
  note: z.string().trim().max(500),
});

export const businessRecord = z
  .strictObject({
    version: z.literal(1),
    legalName: z.string().trim().min(1).max(140),
    filingStatus: z.enum(["not_recorded", "confirmed"]),
    documentNumber: z
      .string()
      .trim()
      .regex(/^(?:L\d{11}|)$/),
    filedOn: date,
    effectiveOn: date,
    verifiedOn: date,
    lastAnnualReportYear: year,
    milestones: z.array(milestone).length(MILESTONES.length),
  })
  .superRefine((b, ctx) => {
    if (new Set(b.milestones.map((m) => m.key)).size !== MILESTONES.length)
      ctx.addIssue({
        code: "custom",
        path: ["milestones"],
        message: "Each milestone must appear once.",
      });
    if (
      b.filingStatus === "confirmed" &&
      (!b.documentNumber || !b.filedOn || !b.effectiveOn || !b.verifiedOn)
    )
      ctx.addIssue({
        code: "custom",
        path: ["filingStatus"],
        message: "A confirmed filing needs the state document number and all three dates.",
      });
    if (b.verifiedOn && b.filedOn && b.verifiedOn < b.filedOn)
      ctx.addIssue({
        code: "custom",
        path: ["verifiedOn"],
        message: "Verification cannot precede the filing.",
      });
    if (
      b.lastAnnualReportYear !== null &&
      (b.filingStatus !== "confirmed" ||
        !b.effectiveOn ||
        b.lastAnnualReportYear < Number(b.effectiveOn.slice(0, 4)) + 1)
    )
      ctx.addIssue({
        code: "custom",
        path: ["lastAnnualReportYear"],
        message: "Enter a filed report year after the confirmed effective year.",
      });
  });
export type BusinessRecord = z.infer<typeof businessRecord>;
export const savedBusiness = z.strictObject({
  record: businessRecord,
  updatedAt: z.iso.datetime({ offset: true }),
});

export function blankBusiness(): BusinessRecord {
  return {
    version: 1,
    legalName: "Aroqon LLC",
    filingStatus: "not_recorded",
    documentNumber: "",
    filedOn: "",
    effectiveOn: "",
    verifiedOn: "",
    lastAnnualReportYear: null,
    milestones: MILESTONES.map(({ key }) => ({ key, status: "not_reviewed", dueOn: "", note: "" })),
  };
}

export function filingState(b: BusinessRecord, today: string) {
  if (b.filingStatus !== "confirmed" || !b.effectiveOn) return "Not recorded";
  return b.effectiveOn > today
    ? "Filing confirmed; future effective date"
    : "Effective date reached";
}

export function annualReport(b: BusinessRecord, today: string) {
  if (b.filingStatus !== "confirmed" || !b.effectiveOn) return null;
  const firstYear = Number(b.effectiveOn.slice(0, 4)) + 1;
  const currentYear = Math.max(firstYear, (b.lastAnnualReportYear ?? firstYear - 1) + 1);
  const due = currentYear + "-05-01";
  const start = currentYear + "-01-01";
  return {
    year: currentYear,
    due,
    status:
      today > due ? "Past deadline; verify" : today >= start ? "Filing window open" : "Upcoming",
  };
}

export function complianceSummary(b: BusinessRecord, today: string) {
  return {
    complete: b.milestones.filter((m) => m.status === "done").length,
    total: b.milestones.length,
    overdue: b.milestones.filter((m) => m.status !== "done" && m.dueOn && m.dueOn < today).length,
  };
}

export function easternDate(now: number) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// Use only an explicit aggregate; project rows may overlap it. No inferred P&L.
export function portfolioReading(metrics: Metric[], metric: string, unit: string, now: number) {
  const row = metrics
    .filter(
      (m) =>
        m.metric === metric &&
        m.project_slug === null &&
        m.unit === unit &&
        Number.isFinite(m.value) &&
        m.value >= 0 &&
        Number.isFinite(Date.parse(m.as_of)) &&
        Date.parse(m.as_of) <= now,
    )
    .sort((a, b) => Date.parse(b.as_of) - Date.parse(a.as_of) || b.id - a.id)[0];
  if (!row) return null;
  return {
    value: row.value,
    source: row.source,
    asOf: row.as_of,
    stale: now - Date.parse(row.as_of) > 7 * 86_400_000,
  };
}
