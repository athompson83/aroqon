import { it, expect, vi } from "vitest";
import { clicksByShow, showClick, showSite, clickKey, platforms } from "../src/lib/show-clicks";
import { sourceFor, prefix } from "../src/lib/human";
import { POST } from "../src/app/api/practice-events/route";
import { countShowClick } from "../src/lib/hq";
vi.mock("../src/lib/hq", () => ({ countShowClick: vi.fn(async () => true) }));
const day = "2026-12-20";
const event = { v: 3, show: "hotwash", platform: "amazon-music" };
function send(body: unknown, origin = "https://www.theresuscitationist.com", headers = {}) {
  const raw = JSON.stringify(body);
  return POST(
    new Request("https://hq.aroqon.com/api/practice-events?audience=2", {
      method: "POST",
      body: raw,
      headers: {
        origin,
        "user-agent": "Mozilla/5.0",
        "content-type": "text/plain;charset=UTF-8",
        "content-length": String(raw.length),
        ...headers,
      },
    }),
  );
}
it("routes each platform into the right show, independently of retail and playback", async () => {
  for (const show of ["hotwash", "handoff"] as const) {
    for (const platform of Object.keys(platforms)) {
      expect((await send({ ...event, show, platform })).status).toBe(204);
      expect(countShowClick).toHaveBeenLastCalledWith(show, platform);
    }
  }
  expect(countShowClick).toHaveBeenCalledTimes(2 * Object.keys(platforms).length);
});
it("rejects forged labels, additional data, unrelated sites and opted-out visits", async () => {
  vi.clearAllMocks();
  expect(showClick.safeParse({ ...event, show: "other" }).success).toBe(false);
  expect((await send({ ...event, platform: "player" })).status).toBe(400);
  expect((await send({ ...event, url: "test" })).status).toBe(400);
  expect((await send(event, "https://masterthenremt.com")).status).toBe(403);
  expect((await send(event, "https://theresuscitationist.com.example.org")).status).toBe(403);
  for (const headers of [{ dnt: "1" }, { "sec-gpc": "1" }, { "user-agent": "Googlebot" }])
    expect((await send(event, undefined, headers)).status).toBe(403);
  expect(countShowClick).not.toHaveBeenCalled();
});
it("keeps shows and time windows separate, including the date boundary", () => {
  const row = (day: string, key: string, value: number) => ({
    source: sourceFor(showSite),
    label: prefix(day) + key,
    day,
    value,
  });
  const key = clickKey("hotwash", "youtube");
  const data = [
    row(day, key, 3),
    row(day, "podcast handoff youtube", 4),
    row(day, "podcast hotwash spotify", 2),
    row(day, "amazon", 40),
    row(day, "podcast hotwash apple-podcasts", 1),
    row("2026-12-19", key, 2),
    row("2026-11-18", key, 150),
    row(day, key, -2),
    { ...row(day, key, 8), source: "Other" },
  ];
  expect(clicksByShow(data, day, 1)).toMatchObject({ hotwash: 6, handoff: 4 });
  expect(clicksByShow(data, "2026-12-19", 7)).toMatchObject({ hotwash: 2, handoff: 0 });
  expect(clicksByShow(data, day, 28).series.find((r) => r.platform === "youtube")).toMatchObject({
    hotwash: 5,
    handoff: 4,
  });
});

it("applies a test correction only to that day, show and platform", () => {
  const r = {
    day,
    source: sourceFor(showSite),
    label: prefix(day) + "podcast hotwash spotify",
    value: 2,
  };
  const correction = {
    day,
    source: "Event exclusions",
    label: day + "/" + showSite + "/podcast/hotwash/spotify",
    value: 1,
  };
  expect(clicksByShow([r, correction], day, 1).hotwash).toBe(1);
  expect(clicksByShow([r, { ...correction, value: 9 }], day, 1).hotwash).toBe(0);
});
