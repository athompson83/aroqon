import { describe, expect, it } from "vitest";
import {
  attention,
  distributed,
  mergeReadings,
  portfolio,
  remaining,
  stageOf,
  type Build,
  type Reading,
} from "./app-portfolio";

const observedAt = "2026-01-15T12:00:00.000Z";
const now = Date.parse(observedAt);
const hour = 3_600_000;
const beta: Build = {
  version: "1.0",
  number: "8",
  status: "Ready to Submit",
  days: 60,
  group: true,
  invites: 1,
  installs: 0,
  sessions: null,
  crashes: null,
  feedback: null,
};
const upload = { ...beta, number: "9", group: false, invites: null };
const app: Omit<Reading, "observedAt"> = {
  id: "12345678",
  team: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  name: "Example",
  version: "1.0",
  state: "Waiting for Review",
  selected: "8",
  builds: [beta],
  store: null,
};
const reading = { ...app, observedAt };
const batch = { observedAt, apps: [app] };

describe("TestFlight eligibility", () => {
  it("requires evidence of distribution, even when an upload is selected for review", () => {
    expect(distributed(upload)).toBe(false);
    const signs = [{ group: true }, { invites: 1 }, { installs: 1 }, { status: "Testing" }];
    for (const evidence of signs) {
      expect(distributed({ ...upload, ...evidence })).toBe(true);
    }
    const onlyUploads = { ...batch, apps: [{ ...app, builds: [upload], selected: "9" }] };
    expect(() => mergeReadings([], onlyUploads, now)).toThrow(/TestFlight/);
  });

  it("keeps an established app when only an unassigned new build is visible", () => {
    const update = {
      observedAt: new Date(now + hour).toISOString(),
      apps: [{ ...app, builds: [upload] }],
    };
    const [saved] = mergeReadings([reading], update, now + hour);
    expect(saved.builds).toEqual([upload]);
  });

  it("distinguishes a newer build from the one awaiting review", () => {
    const [saved] = mergeReadings(
      [],
      { ...batch, apps: [{ ...app, builds: [upload, beta] }] },
      now,
    );
    expect(saved.selected).toBe("8");
    expect(saved.builds[0].number).toBe("9");
    expect(attention(saved, now).text).toMatch(/build 8.*build 9/i);
  });
});

describe("Portfolio updates", () => {
  it("replays safely, preserves omitted apps and distinguishes unknown metrics from zero", () => {
    const other = { ...reading, id: "22345678" };
    const current = mergeReadings([other], batch, now);
    expect(mergeReadings(current, batch, now)).toEqual(current);
    expect(current).toEqual([other, reading]);
    const et = { ...batch, observedAt: "2026-01-15T07:00:00-05:00" };
    expect(mergeReadings(current, et, now)).toEqual(current);
    expect(current[1].builds[0].installs).toBe(0);
    expect(current[1].builds[0].sessions).toBeNull();
  });

  it("rejects duplicate apps, duplicate build identities and malformed readings", () => {
    expect(() => mergeReadings([], { observedAt, apps: [app, app] }, now)).toThrow();
    expect(portfolio.safeParse([reading, reading]).success).toBe(false);
    for (const builds of [[], [beta, beta], [{ ...beta, days: 91 }], [{ ...beta, crashes: -1 }]]) {
      expect(() => mergeReadings([], { ...batch, apps: [{ ...app, builds }] }, now)).toThrow();
    }
    expect(portfolio.safeParse([{ ...reading, builds: [beta, beta] }]).success).toBe(false);
  });

  it("rejects stale, conflicting, future and cross-team writes without changing saved data", () => {
    const current = [reading];
    for (const change of [
      { observedAt: new Date(now - hour).toISOString() },
      { apps: [{ ...app, state: "Rejected" }] },
      { observedAt: new Date(now + hour).toISOString() },
      {
        observedAt: new Date(now + 1000).toISOString(),
        apps: [{ ...app, team: "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee" }],
      },
    ]) {
      expect(() => mergeReadings(current, { ...batch, ...change }, now)).toThrow();
    }
    expect(current).toEqual([{ ...app, observedAt }]);
  });

  it("keeps store counts separate from beta counts and rejects future windows", () => {
    const store = {
      end: "2026-01-14",
      downloads: 13,
      activeDevices: 8,
      proceedsUSD: 5.5,
      crashes: 2,
    };
    const input = { observedAt, apps: [{ ...app, store }] };
    const [saved] = mergeReadings([], input, now);
    expect(saved.store).toEqual(store);
    expect(saved.builds[0].crashes).toBeNull();
    const future = { ...app, store: { ...store, end: "2026-01-16" } };
    expect(() => mergeReadings([], { observedAt, apps: [future] }, now)).toThrow();
  });
});

describe("Release decisions", () => {
  it("groups Store progress independently from beta status", () => {
    expect(stageOf("Prepare for Submission")).toBe("Preparing");
    expect(stageOf("Waiting for Review")).toBe("App Review");
    expect(stageOf("Pending Developer Release")).toBe("Distribution");
    expect(stageOf("Not Available on App Store")).toBe("Needs attention");
    expect(stageOf("Metadata Rejected")).toBe("Needs attention");
  });

  it("counts whole days since observation, respecting missing expiry and expired builds", () => {
    expect(remaining(reading, beta, now + 23 * hour)).toBe(60);
    expect(remaining(reading, beta, now + 24 * hour)).toBe(59);
    expect(remaining(reading, beta, now + 61 * 24 * hour)).toBe(0);
    expect(remaining(reading, { ...beta, days: null }, now)).toBeNull();
    expect(remaining(reading, { ...beta, status: "Expired", days: null }, now)).toBe(0);
  });

  it("flags stale data, imminent expiry, crashes, feedback and unresolved review issues", () => {
    expect(attention(reading, now).urgent).toBe(false);
    expect(attention(reading, now + 37 * hour).urgent).toBe(true);
    expect(attention({ ...reading, state: "Rejected" }, now).urgent).toBe(true);
    for (const problem of [{ days: 14 }, { feedback: 1 }, { crashes: 1 }]) {
      const latest = { ...beta, ...problem };
      expect(attention({ ...reading, builds: [latest] }, now).urgent).toBe(true);
    }
  });
});
