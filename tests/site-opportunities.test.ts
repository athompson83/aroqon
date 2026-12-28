import { expect, it } from "vitest";
import { siteOpportunities } from "@/lib/site-opportunities";

const event = (channel: string, kind: string, hits: number, site = "masteringcardiology") => ({
  site,
  channel,
  kind,
  hits,
});
it("compares the busiest source to better-performing sources on the same site with sufficient loads", () => {
  const [row] = siteOpportunities([
    event("direct", "view", 778),
    event("direct", "study", 16),
    event("owned", "view", 175),
    event("owned", "study", 39),
    event("referral", "view", 99),
    event("referral", "study", 89),
    event("social", "view", 3000, "master-the-nremt"),
    event("social", "study", 3000, "master-the-nremt"),
  ]);
  expect(row.state).toBe("review");
  expect(row.primary?.per100).toBeCloseTo(2.057, 2);
  expect(row.reference?.channel).toBe("owned");
});
it("does not convert unobserved events, missing views or unrelated actions into outcomes", () => {
  const [a, b, c, d] = siteOpportunities([
    event("direct", "view", 400),
    event("direct", "amazon", 17),
    event("social", "study", 7, "master-the-nremt"),
    event("direct", "view", 124, "the-resuscitationist"),
    event("direct", "signup", 9, "the-resuscitationist"),
  ]);
  expect(a.state).toBe("verify");
  expect(a.primary?.clicks).toBeNull();
  expect(b.state).toBe("missing");
  expect(c.primary?.clicks).toBe(9);
  expect(c.state).toBe("monitor");
  expect(d.state).toBe("missing");
});
it("preserves repeat clicks, and does not compare low-volume samples", () => {
  const [row] = siteOpportunities([
    event("social", "view", 30),
    event("social", "study", 45),
    event("direct", "view", 10),
  ]);
  expect(row.primary?.per100).toBe(150);
  expect(row.reference).toBeUndefined();
  expect(row.state).toBe("collect");
});
it("flags a high-volume channel with no recorded clicks when a peer reports clicks", () => {
  const [row] = siteOpportunities([
    event("direct", "view", 100),
    event("referral", "view", 10),
    event("referral", "study", 1),
  ]);
  expect(row.primary?.clicks).toBe(0);
  expect(row.state).toBe("review");
  expect(row.reference).toBeUndefined();
});
