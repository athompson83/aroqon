import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { POST } from "@/app/api/partnership-calendar/route";
import {
  authenticated,
  bridgeKey,
  endpointId,
  signedMessage,
  wakeCalendar,
} from "@/lib/calendar-bridge";
import { calendarConnection, consumeNonce, readOutreach, writeOutreach } from "@/lib/hq";
import type { Prospect } from "@/lib/outreach";

vi.mock("@/lib/hq", () => ({
  calendarConnection: vi.fn(),
  consumeNonce: vi.fn(),
  readOutreach: vi.fn(),
  writeOutreach: vi.fn(),
}));
vi.mock("@/lib/env", () => ({
  env: () => ({ HQ_OWNER_EMAIL: "owner@example.org", HQ_SESSION_SECRET: "test-only".repeat(5) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const connection = {
  pairing: randomUUID(),
  wake: null,
  deployment: "test_deployment_".repeat(2),
  checked_at: null,
  held: [],
};
const row: Prospect = {
  id: "example",
  revision: 4,
  company: "Sample",
  name: "Guest",
  email: "guest@example.org",
  stage: "replied",
  due: null,
  review: "2027-01-02",
  note: "Private lead note",
  topic: "Consulting",
  amount: null,
  brief: "Private brief",
  events: [
    {
      id: "log",
      at: "2026-12-10T12:00:00Z",
      kind: "reply",
      channel: "linkedin",
      body: "Private reply",
    },
  ],
};
const lead = {
  id: row.id,
  company: row.company,
  email: row.email,
  revision: row.revision,
  active: true,
};
const endpoint = "https://hq.aroqon.com/api/partnership-calendar";
function request(envelope: unknown) {
  return POST(
    new Request(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(envelope),
    }),
  );
}
function directory(ts = Date.now(), account = "owner@example.org") {
  const nonce = randomUUID();
  const body = JSON.stringify({ op: "directory", account });
  const mac = createHmac("sha256", bridgeKey(connection.pairing))
    .update(["hq-v1", ts, nonce, body].join("\n"))
    .digest("hex");
  return { ts, nonce, body, mac };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-01T16:00:00Z"));
  vi.mocked(calendarConnection).mockResolvedValue(connection);
  vi.mocked(readOutreach).mockResolvedValue([row]);
  vi.mocked(writeOutreach).mockResolvedValue(1);
  const seen = new Set<string>();
  vi.mocked(consumeNonce).mockImplementation(async (nonce) => {
    if (seen.has(nonce)) return false;
    seen.add(nonce);
    return true;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("rejects unsigned, invalid, stale, future, wrong-account and disconnected calls before reading leads", async () => {
  const message = directory();
  expect(authenticated(message, bridgeKey(randomUUID()))).toBe(false);
  expect((await request({ op: "directory" })).status).toBe(400);
  expect((await request({ ...message, mac: "0".repeat(64) })).status).toBe(401);
  expect((await request(directory(Date.now() - 90001))).status).toBe(401);
  expect((await request(directory(Date.now() + 90001))).status).toBe(401);
  expect((await request(directory(Date.now(), "different@example.org"))).status).toBe(403);
  vi.mocked(calendarConnection).mockResolvedValueOnce(null);
  expect((await request(message)).status).toBe(401);
  expect(consumeNonce).not.toHaveBeenCalled();
  expect(readOutreach).not.toHaveBeenCalled();
  expect(writeOutreach).not.toHaveBeenCalled();
});

it("returns only the matching directory fields and rejects a replay", async () => {
  const message = directory();
  const first = await request(message);
  expect(first.status).toBe(200);
  expect(first.headers.get("cache-control")).toContain("no-store");
  expect(await first.json()).toEqual({ leads: [lead] });
  expect(consumeNonce).toHaveBeenCalledWith("calendar:" + message.nonce);
  const replay = await request(message);
  expect(replay.status).toBe(409);
  expect(await replay.json()).toEqual({ action: "hold" });
  expect(readOutreach).toHaveBeenCalledTimes(1);
  expect(writeOutreach).not.toHaveBeenCalled();
});

it("limits wake requests to Google script deployments and fails closed when disconnected", async () => {
  const target = "https://script.google.com/macros/s/" + connection.deployment + "/exec";
  expect(endpointId(target)).toBe(connection.deployment);
  for (const url of [
    target + "?token=abc",
    target.replace("google.com", "google.com.example.org"),
    target.replace("https:", "http:"),
  ])
    expect(endpointId(url)).toBeUndefined();
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  vi.mocked(calendarConnection).mockResolvedValueOnce({ ...connection, deployment: null });
  expect(await wakeCalendar()).toBe(false);
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(Response.redirect("https://example.org/", 302));
  expect(await wakeCalendar()).toBe(false);
});

// Run the actual Apps Script against synthetic Google services. Apps Script's
// fetch is synchronous, so capture each signed POST and replay it into Next.
function worker() {
  const messages: ReturnType<typeof signedMessage.parse>[] = [];
  const seen = new Map<string, string>();
  const event = {
    id: "meeting123",
    status: "confirmed",
    updated: "2026-12-31T09:00:00Z",
    start: { dateTime: "2027-01-05T19:00:00Z" },
    end: { dateTime: "2027-01-05T19:20:00Z" },
    summary: "Coffee ☕",
    description: "Private calendar notes",
    organizer: { email: "GUEST@example.org" },
    attendees: [{ email: "owner@example.org", self: true }, { email: "unrelated@example.org" }],
  };
  const script = runInNewContext(readFileSync("google/Code.gs", "utf8") + "\n;({doPost})", {
    Date,
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => bridgeKey(connection.pairing) }),
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => "owner@example.org" }) },
    Utilities: {
      Charset: { UTF_8: "utf8" },
      getUuid: randomUUID,
      computeHmacSha256Signature: (data: string, key: string) =>
        Array.from(new Int8Array(createHmac("sha256", key).update(data).digest())),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k: string) => seen.get(k),
        put: (k: string, v: string) => seen.set(k, v),
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Calendar: { Events: { list: () => ({ items: [event] }), get: () => event } },
    UrlFetchApp: {
      fetch: (url: string, { payload }: { payload: string }) => {
        if (url !== endpoint) throw Error("Unexpected endpoint");
        const envelope = signedMessage.parse(JSON.parse(payload));
        messages.push(envelope);
        const { op } = JSON.parse(envelope.body);
        const response =
          op === "directory"
            ? { leads: [lead] }
            : op === "compare"
              ? { action: "import" }
              : { ok: true };
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify(response) };
      },
    },
    ContentService: { createTextOutput: (output: string) => output },
  }) as { doPost: (e: { postData: { contents: string } }) => string };
  return { messages, post: (contents: string) => script.doPost({ postData: { contents } }) };
}

it("handles a signed wake once and imports an arbitrary title by organizer email through the signed route", async () => {
  const send = vi
    .fn()
    .mockResolvedValue(Response.redirect("https://script.googleusercontent.com/result", 302));
  vi.stubGlobal("fetch", send);
  expect(await wakeCalendar()).toBe(true);
  const [url, options] = send.mock.calls[0];
  expect(endpointId(url)).toBe(connection.deployment);
  expect(options).toMatchObject({ method: "POST", redirect: "manual", cache: "no-store" });
  const wake = signedMessage.parse(JSON.parse(options.body));
  expect(wake.body).toBe("wake");
  expect((await request(wake)).status).toBe(401);
  const { messages, post } = worker();
  expect(post(JSON.stringify({ ...wake, mac: "0".repeat(64) }))).toBe("");
  expect(messages).toHaveLength(0);
  expect(post(options.body)).toBe("");
  expect(post(options.body)).toBe("");
  expect(messages.map((x) => JSON.parse(x.body).op)).toEqual(["directory", "compare", "complete"]);
  const comparison = JSON.parse(messages[1].body);
  expect(comparison.events[0].participants).toEqual([row.email]);
  expect(messages[1].body).not.toContain("unrelated@example.org");
  expect(messages[1].body).not.toContain("Private calendar notes");
  expect(await (await request(messages[0])).json()).toEqual({ leads: [lead] });
  expect(await (await request(messages[1])).json()).toEqual({ action: "import" });
  expect((await request(messages[1])).status).toBe(409);
  expect(await (await request(messages[2])).json()).toEqual({ ok: true });
  expect(writeOutreach).toHaveBeenCalledExactlyOnceWith([
    {
      ...row,
      meeting: { date: "2027-01-05", start: "14:00", end: "14:20" },
      google: expect.objectContaining({ eventId: "meeting123" }),
    },
  ]);
  expect(revalidatePath).toHaveBeenCalledWith("/partnerships");
  expect(calendarConnection).toHaveBeenCalledWith("complete", {
    pairing: connection.pairing,
    wake: wake.nonce,
    held: [],
  });
});
