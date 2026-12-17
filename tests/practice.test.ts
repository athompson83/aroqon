import { expect, it } from "vitest";
import { counts, parseCampaign } from "../src/lib/practice";
it("accepts only appropriate practice signals", () => {
  const h = new Headers({
    origin: "https://www.theresuscitationist.com",
    "sec-fetch-mode": "cors",
    "content-type": "text/plain;charset=utf-8",
  });
  const e = { source: "ecg_paper", kind: "answer" };
  const call = (changes = {}) => parseCampaign(h, JSON.stringify({ ...e, ...changes }));
  expect(call()).toEqual(e);
  expect(call({ source: "medication", kind: "download" })).toBeTruthy();
  for (const change of [
    { source: "unknown" },
    { source: "ketorolac" },
    { kind: "download" },
    { student: "private" },
  ])
    expect(call(change)).toBeNull();
  h.set("origin", "https://invalid.com");
  expect(call()).toBeNull();
  expect(counts.parse([{ ...e, recent: 2, previous: null }])).toHaveLength(1);
});
