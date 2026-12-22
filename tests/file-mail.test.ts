import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/file-mail/route";
import { mailCatalog, mailLocation } from "@/lib/account-files";

const mock = vi.hoisted(() => ({
  owner: vi.fn(),
  wait: vi.fn(),
  get: vi.fn(),
  list: vi.fn(),
  incoming: vi.fn(),
  attachments: vi.fn(),
}));
vi.mock("node:timers/promises", () => ({ setTimeout: mock.wait }));
vi.mock("@/lib/auth", () => ({ isOwner: mock.owner }));
vi.mock("@/lib/env", () => ({ env: () => ({ RESEND_API_KEY: "test" }) }));
vi.mock("resend", () => ({
  Resend: class {
    emails = {
      get: mock.get,
      list: mock.list,
      receiving: { list: mock.incoming },
      attachments: { list: mock.attachments },
    };
  },
}));

const read = (query: string, headers: Record<string, string> = {}) =>
  GET(new Request("https://hq.example.org/api/file-mail?" + query, { headers }));
const file = {
  id: crypto.randomUUID(),
  filename: "Proposal.pdf",
  size: 1200,
  download_url: "secret",
};
const message = {
  id: crypto.randomUUID(),
  from: "Adam <Adam@RiseSWFL.com>",
  to: ["info@certivo.tools"],
  received_for: ["Support <SUPPORT@Kynomy.Axtevi.com>"],
  subject: "Proposal",
  created_at: "2026-12-22 01:02:03.123456+00",
  attachments: [file],
  text: "secret",
  html: "secret",
  headers: { private: "secret" },
};
const after = crypto.randomUUID();
const page = (data: unknown[], has_more = false) => ({ data: { data, has_more } });

let clock = Date.now();
afterEach(() => {
  vi.restoreAllMocks();
});
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(Date, "now").mockImplementation(() => clock);
  mock.wait.mockImplementation(async (ms: number) => {
    clock += ms;
  });
  mock.owner.mockResolvedValue(true);
  mock.attachments.mockResolvedValue(page([file]));
});

it("requires the owner and unambiguous same-origin queries before accessing provider data", async () => {
  const query = "direction=sent&id=" + message.id;
  mock.owner.mockResolvedValueOnce(false);
  expect((await read(query)).status).toBe(401);
  expect((await read(query, { origin: "https://elsewhere.example.org" })).status).toBe(403);
  expect((await read(query, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  for (const invalid of [
    "",
    "direction=both",
    "direction=received&after=bad",
    "direction=sent&id=bad",
    query + "&after=" + after,
    query + "&id=" + message.id,
    query + "&url=test",
  ]) {
    expect((await read(invalid)).status).toBe(400);
  }
  for (const method of [mock.incoming, mock.get, mock.list, mock.attachments])
    expect(method).not.toHaveBeenCalled();
});

it("indexes received attachments in provider order with one call and no message content", async () => {
  const second = {
    ...message,
    id: crypto.randomUUID(),
    created_at: "2026-12-23T00:00:00Z",
    received_for: [],
    attachments: [{ ...file, filename: "../unsafe\r.pdf" }],
  };
  const empty = { ...message, id: crypto.randomUUID(), attachments: [] };
  mock.incoming.mockResolvedValue(page([message, second, empty], true));
  const response = await read("direction=received&after=" + after);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const result = await response.json();
  expect(mailCatalog.parse(result)).toEqual(result);
  expect(result.next).toBe(empty.id);
  expect(result.files[0]).toEqual({
    id: "received:" + message.id + ":" + file.id,
    source: "received",
    name: "Proposal.pdf",
    account: "support@kynomy.axtevi.com",
    context: "Proposal",
    createdAt: "2026-12-22T01:02:03.123Z",
    size: 1200,
    folder: "",
  });
  expect(result.files[1]).toMatchObject({
    name: "_unsafe_.pdf",
    account: "info@certivo.tools",
    createdAt: "2026-12-23T00:00:00.000Z",
  });
  expect(JSON.stringify(result)).not.toContain("secret");
  expect(mock.incoming).toHaveBeenCalledExactlyOnceWith({ limit: 100, after });
  expect(mock.attachments).not.toHaveBeenCalled();
});

it("leaves unknown or ambiguous envelope accounts unassigned", async () => {
  mock.incoming.mockResolvedValue(
    page(
      [
        ["x@example.org"],
        ["x@notcertivo.tools"],
        ["a@certivo.tools", "b@certivo.tools"],
        ["bad@@certivo.tools"],
        ["a@certivo.tools", "A@certivo.tools", "x@example.org"],
      ].map((received_for) => ({ ...message, id: crypto.randomUUID(), received_for })),
    ),
  );
  const result = mailCatalog.parse(await (await read("direction=received")).json());
  expect(result.files.map((f) => f.account)).toEqual(["", "", "", "", "a@certivo.tools"]);
  expect(result.next).toBeNull();
});

it("paces outgoing lookups and resumes after the last indexed envelope, skipping relays", async () => {
  const rows = Array.from({ length: 7 }, () => ({ ...message, id: crypto.randomUUID() }));
  rows[1].from = "no-reply@riseswfl.com";
  rows[2].from = "forwarding@certivo.tools";
  const copy = { ...message, from: "Relay <forwarding@riseswfl.com>" };
  mock.list.mockResolvedValue(page([copy, ...rows]));
  const result = await (await read("direction=sent&after=" + after)).json();
  expect(result.first).toBe(copy.id);
  expect(result.scanned).toEqual([copy, ...rows.slice(0, 6)].map((row) => row.id));
  expect(mock.list).toHaveBeenCalledExactlyOnceWith({ limit: 100, after });
  expect(mock.attachments.mock.calls.map(([opts]) => opts.emailId)).toEqual(
    rows.slice(0, 6).map((row) => row.id),
  );
  expect(mock.wait.mock.calls.length).toBeGreaterThanOrEqual(6);
  expect(mock.wait.mock.calls.every(([ms]) => ms >= 500)).toBe(true);
  expect(result.next).toBe(rows[5].id);
  expect(result.files).toHaveLength(6);
  expect(result.files[0]).toMatchObject({ source: "sent", account: "adam@riseswfl.com" });
  expect(mailLocation(result.files[0].id)).toEqual({
    direction: "sent",
    message: rows[0].id,
    file: file.id,
  });
  expect(mock.get).not.toHaveBeenCalled();
});

it("paces adjacent requests and advances past pages with no files", async () => {
  mock.list.mockResolvedValueOnce(page([message], true)).mockResolvedValueOnce(page([]));
  mock.attachments.mockResolvedValueOnce(page([]));
  const first = await (await read("direction=sent")).json();
  expect(first).toEqual({ files: [], next: message.id, first: message.id, scanned: [message.id] });
  const start = clock;
  const last = await (await read("direction=sent&after=" + message.id)).json();
  expect(last).toEqual({ files: [], next: null, first: null, scanned: [] });
  expect(clock - start).toBeGreaterThanOrEqual(500);
});

it("supports a single outgoing message even if automated and follows attachment cursors", async () => {
  mock.get.mockResolvedValue({ data: { ...message, from: "notifications@example.org" } });
  mock.attachments
    .mockResolvedValueOnce(page([file], true))
    .mockResolvedValueOnce(page([{ ...file, id: crypto.randomUUID(), filename: null }]));
  const result = await (await read("direction=sent&id=" + message.id)).json();
  expect(result.next).toBeNull();
  expect(result).not.toHaveProperty("scanned");
  expect(result.files[1]).toMatchObject({ account: "", name: "attachment" });
  expect(JSON.stringify(result)).not.toContain("secret");
  expect(mock.get).toHaveBeenCalledExactlyOnceWith(message.id);
  expect(mock.list).not.toHaveBeenCalled();
  expect(mock.attachments).toHaveBeenLastCalledWith({
    emailId: message.id,
    after: file.id,
    limit: 100,
  });
});

it("does not leak upstream errors, accept mismatched IDs or return a stuck cursor", async () => {
  mock.get
    .mockResolvedValueOnce({ data: { ...message, id: after } })
    .mockResolvedValueOnce({ data: message });
  const query = "direction=sent&id=" + message.id;
  expect((await read(query)).status).toBe(502);
  mock.attachments.mockResolvedValueOnce({ error: { statusCode: 429, message: "secret" } });
  const response = await read(query);
  expect(response.status).toBe(429);
  expect(await response.text()).toBe("");
  mock.incoming.mockResolvedValueOnce(page([], true));
  expect((await read("direction=received")).status).toBe(502);
  mock.list.mockResolvedValueOnce(page([message], true));
  expect((await read("direction=sent&after=" + message.id)).status).toBe(502);
});
