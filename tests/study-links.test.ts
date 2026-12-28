import { expect, it, vi } from "vitest";
import { studyEvent, studyResults } from "../src/lib/study-links";
import { POST } from "../src/app/api/reach/route";
import { recordStudyEvent } from "../src/lib/hq";
vi.mock("../src/lib/hq", () => ({ recordStudyEvent: vi.fn(async () => true) }));
const mc = "https://www.masteringcardiology.com",
  nremt = "https://masterthenremt.com";
const quiz = { v: 5, kind: "quiz_start", channel: "direct" };
const build = (body: unknown = quiz, more: Record<string, string> = {}) => {
  const bytes = JSON.stringify(body);
  return new Request("https://hq.aroqon.com/api/reach", {
    method: "POST",
    headers: {
      origin: mc,
      "user-agent": "Browser",
      "content-length": String(bytes.length),
      "content-type": "text/plain;charset=UTF-8",
      ...more,
    },
    body: bytes,
  });
};
it("only accepts fixed event and origin pairs", () => {
  for (const kind of ["quiz_start", "home_view", "nremt_sample"])
    for (const channel of ["direct", "owned", "other"])
      expect(studyEvent(mc, { v: 5, kind, channel })).toBeTruthy();
  for (const channel of ["masterthenremt", "theresuscitationist"])
    expect(studyEvent(mc, { v: 5, kind: "quiz_arrival", channel })).toBeTruthy();
  expect(
    studyEvent(nremt, { v: 5, kind: "sample_arrival", channel: "masteringcardiology" }),
  ).toBeTruthy();
  expect(studyEvent(nremt, { v: 5, kind: "quiz_link", channel: "masterthenremt" })).toBeTruthy();
  for (const origin of [
    null,
    nremt,
    mc + ".evil.org",
    "https://captivate.axtevi.com",
    "http://www.masteringcardiology.com",
  ])
    expect(studyEvent(origin, quiz)).toBeNull();
  for (const body of [
    { ...quiz, user: "a" },
    { ...quiz, v: 1 },
    { ...quiz, channel: "google" },
    { ...quiz, kind: "quiz_arrival" },
  ])
    expect(studyEvent(mc, body)).toBeNull();
});
it("retains opt-outs, crawler exclusions and exact payload validation", async () => {
  for (const h of [{ "sec-gpc": "1" }, { dnt: "1" }, { "user-agent": "HeadlessChrome" }] as Record<
    string,
    string
  >[])
    expect((await POST(build(quiz, h))).status).toBe(403);
  expect((await POST(build({ ...quiz, url: "private" }))).status).toBe(400);
  expect(recordStudyEvent).not.toHaveBeenCalled();
  expect((await POST(build())).status).toBe(204);
  expect(recordStudyEvent).toHaveBeenCalledExactlyOnceWith(
    "masteringcardiology",
    "direct",
    "quiz_start",
  );
  vi.mocked(recordStudyEvent).mockRejectedValueOnce(new Error("offline"));
  expect((await POST(build())).status).toBe(503);
});
it("keeps aggregate study traffic, home clicks and partner referrals distinct", () => {
  const event = (kind: string, hits: number, channel = "direct", site = "masteringcardiology") => ({
    site,
    kind,
    channel,
    hits,
  });
  const r = studyResults([
    event("view", 501),
    event("study", 15),
    event("study.home_view", 20),
    event("study.quiz_start", 3),
    event("study.home_view", 2, "owned"),
    event("study.nremt_sample", 5),
    event("study.nremt_sample", 1, "owned"),
    event("study.sample_arrival", 4, "masteringcardiology", "master-the-nremt"),
    event("study.quiz_link", 6, "masterthenremt", "master-the-nremt"),
    event("study.quiz_arrival", 4, "masterthenremt"),
    event("study.quiz_arrival", 9, "theresuscitationist"),
  ]);
  expect(r.home.map((h) => h.rate)).toEqual([15, 0, null]);
  expect(r.links.map((l) => [l.clicks, l.arrivals])).toEqual([
    [6, 4],
    [6, 4],
    [null, 9],
  ]);
  expect(
    studyResults([event("study.home_view", 3), event("study.quiz_start", 4)]).home[0].rate,
  ).toBeNull();
});
