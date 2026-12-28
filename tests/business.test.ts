import { describe, expect, it } from "vitest";
import {
  businessRecord,
  blankBusiness,
  annualReport,
  filingState,
  portfolioReading,
  complianceSummary,
  type BusinessRecord,
} from "../src/lib/business";
import type { Metric } from "../src/lib/hq-types";

const saved: BusinessRecord = {
  ...blankBusiness(),
  legalName: "Example LLC",
  filingStatus: "confirmed",
  documentNumber: "L26000000001",
  filedOn: "2026-12-22",
  effectiveOn: "2027-01-01",
  verifiedOn: "2026-12-28",
};

describe("business record and compliance", () => {
  it("starts with no unverified legal or financial claims", () => {
    const b = blankBusiness();
    expect(businessRecord.parse(b)).toEqual(b);
    expect(filingState(b, "2027-01-01")).toBe("Not recorded");
    expect(annualReport(b, "2027-01-01")).toBeNull();
  });
  it("requires evidence dates and a valid state filing reference for confirmation", () => {
    expect(businessRecord.safeParse({ ...saved, documentNumber: "" }).success).toBe(false);
    expect(businessRecord.safeParse({ ...saved, effectiveOn: "2027-02-31" }).success).toBe(false);
    expect(businessRecord.safeParse({ ...saved, verifiedOn: "2026-12-20" }).success).toBe(false);
    expect(businessRecord.safeParse({ ...saved, ein: "123456789" }).success).toBe(false);
    expect(businessRecord.safeParse(saved).success).toBe(true);
  });
  it("distinguishes a confirmed future effective date from an effective filing", () => {
    expect(filingState(saved, "2026-12-31")).toBe("Filing confirmed; future effective date");
    expect(filingState(saved, "2027-01-01")).toBe("Effective date reached");
  });
  it("uses the Florida effective year, not filing year, for first annual report", () => {
    expect(annualReport(saved, "2026-12-28")).toEqual({
      year: 2028,
      due: "2028-05-01",
      status: "Upcoming",
    });
    expect(annualReport(saved, "2028-01-01")?.status).toBe("Filing window open");
    expect(annualReport(saved, "2028-05-02")?.status).toBe("Past deadline; verify");
    expect(annualReport({ ...saved, lastAnnualReportYear: 2028 }, "2028-05-01")?.due).toBe(
      "2029-05-01",
    );
    expect(businessRecord.safeParse({ ...saved, lastAnnualReportYear: 2027 }).success).toBe(false);
  });
  it("does not trust duplicate or unknown milestones or unbounded notes", () => {
    const b = blankBusiness();
    expect(
      businessRecord.safeParse({ ...b, milestones: [...b.milestones, b.milestones[0]] }).success,
    ).toBe(false);
    expect(
      businessRecord.safeParse({
        ...b,
        milestones: [{ ...b.milestones[0], key: "fake" }, ...b.milestones.slice(1)],
      }).success,
    ).toBe(false);
    expect(
      businessRecord.safeParse({
        ...b,
        milestones: [{ ...b.milestones[0], note: "x".repeat(501) }, ...b.milestones.slice(1)],
      }).success,
    ).toBe(false);
  });
  it("counts only owner-recorded completion and explicit due dates", () => {
    const b = blankBusiness();
    const m = b.milestones.map((x, i) =>
      i === 0
        ? { ...x, status: "done" as const, dueOn: "2026-12-10" }
        : i === 1
          ? { ...x, dueOn: "2026-12-27" }
          : x,
    );
    expect(complianceSummary({ ...b, milestones: m }, "2026-12-28")).toEqual({
      complete: 1,
      total: m.length,
      overdue: 1,
    });
  });
});
const metric = (changes: Partial<Metric> = {}): Metric => ({
  id: 1,
  metric: "mrr",
  project_slug: null,
  value: 0,
  unit: "usd",
  source: "stripe",
  as_of: "2026-12-28T10:00:00Z",
  ...changes,
});
describe("finance snapshot", () => {
  it("does not add a portfolio total to per-project readings", () => {
    expect(
      portfolioReading(
        [metric({ value: 12 }), metric({ project_slug: "x", value: 5 })],
        "mrr",
        "usd",
        Date.parse("2026-12-28T11:00:00Z"),
      )?.value,
    ).toBe(12);
    expect(
      portfolioReading(
        [metric({ project_slug: "x", value: 5 })],
        "mrr",
        "usd",
        Date.parse("2026-12-28T11:00:00Z"),
      ),
    ).toBeNull();
  });
  it("preserves zero and makes stale, future, and wrong-unit readings explicit", () => {
    const now = Date.parse("2026-12-28T11:00:00Z");
    expect(portfolioReading([metric()], "mrr", "usd", now)).toMatchObject({
      value: 0,
      stale: false,
    });
    expect(
      portfolioReading([metric({ as_of: "2026-12-01T10:00:00Z" })], "mrr", "usd", now)?.stale,
    ).toBe(true);
    expect(
      portfolioReading([metric({ as_of: "2026-12-29T10:00:00Z" })], "mrr", "usd", now),
    ).toBeNull();
    expect(portfolioReading([metric({ unit: "pct" })], "mrr", "usd", now)).toBeNull();
  });
});
