import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BlobNotFoundError, BlobPreconditionFailedError } from "@vercel/blob";
import { GET, POST } from "@/app/api/sent-file-index/route";

const mock = vi.hoisted(() => ({
  owner: vi.fn(),
  head: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
  page: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ isOwner: mock.owner }));
vi.mock("@/app/api/file-mail/route", () => ({ GET: mock.page }));
vi.mock("@vercel/blob", () => ({
  head: mock.head,
  get: mock.get,
  put: mock.put,
  BlobNotFoundError: class extends Error {},
  BlobPreconditionFailedError: class extends Error {},
}));

const key = "file-organization/sent.json";
const origin = "https://hq.example.org";
const url = origin + "/api/sent-file-index";
const retrieve = (headers: Record<string, string> = {}) => GET(new Request(url, { headers }));
const advance = (headers: Record<string, string> = { origin }) =>
  POST(new Request(url, { method: "POST", headers }));
const first = crypto.randomUUID(),
  other = crypto.randomUUID(),
  cursor = crypto.randomUUID();
const file = {
  id: "sent:" + first + ":" + crypto.randomUUID(),
  name: "Proposal.pdf",
  source: "sent",
  createdAt: "2026-12-22T00:00:00.000Z",
  context: "Proposal",
  size: 2000,
  account: "info@riseswfl.com",
  folder: "",
};
const complete = { files: [file], first, previous: null, after: null, checked: 0 };
const page = { files: [file], first, scanned: [first], next: null };
const now = Date.parse("2026-12-22T12:00:00Z");
let blob: string | null;
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(Date, "now").mockReturnValue(now);
  blob = null;
  mock.owner.mockResolvedValue(true);
  mock.head.mockImplementation(async () => {
    if (!blob) throw new BlobNotFoundError();
    return { etag: "storage-version" };
  });
  mock.get.mockImplementation(async () => ({
    stream: new Response(blob).body,
    blob: { etag: 'W/"http-etag"' },
  }));
  mock.put.mockImplementation(async (_path: string, body: string) => {
    blob = body;
  });
  mock.page.mockImplementation(async () => Response.json(page));
});
afterEach(() => {
  vi.restoreAllMocks();
});

it("requires owner access and rejects foreign origins before storage or provider calls", async () => {
  mock.owner.mockResolvedValue(false);
  expect((await retrieve()).status).toBe(401);
  expect((await advance()).status).toBe(401);
  mock.owner.mockResolvedValue(true);
  expect((await retrieve({ origin: "https://other.example.org" })).status).toBe(403);
  expect((await retrieve({ "sec-fetch-site": "cross-site" })).status).toBe(403);
  expect((await advance({})).status).toBe(403);
  expect((await advance({ origin: "https://elsewhere.example.org" })).status).toBe(403);
  for (const method of [mock.head, mock.get, mock.put, mock.page])
    expect(method).not.toHaveBeenCalled();
});

it("returns the private snapshot on GET without scanning or writing, even when unfinished", async () => {
  const response = await retrieve();
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ files: [], more: false, checked: 0 });
  blob = JSON.stringify({ ...complete, after: cursor });
  expect(await (await retrieve()).json()).toEqual({ files: [file], more: true, checked: 0 });
  expect(mock.get).toHaveBeenCalledExactlyOnceWith(key, { access: "private", useCache: false });
  expect(mock.page).not.toHaveBeenCalled();
  expect(mock.put).not.toHaveBeenCalled();
});

it("resumes after an empty relay page, persists metadata only and reuses a fresh snapshot", async () => {
  mock.page
    .mockResolvedValueOnce(
      Response.json({ files: [], first: other, scanned: [other, cursor], next: cursor }),
    )
    .mockResolvedValueOnce(
      Response.json({ ...page, files: [{ ...file, download_url: "private", body: "private" }] }),
    );
  expect(await (await advance()).json()).toEqual({ files: [], more: true, checked: 0 });
  expect(mock.put).toHaveBeenCalledWith(
    key,
    expect.any(String),
    expect.objectContaining({
      access: "private",
      allowOverwrite: false,
      addRandomSuffix: false,
    }),
  );
  const expected = { files: [file], more: false, checked: now };
  expect(await (await advance()).json()).toEqual(expected);
  expect(mock.page.mock.calls.map(([request]) => request.url)).toEqual([
    origin + "/api/file-mail?direction=sent",
    origin + "/api/file-mail?direction=sent&after=" + cursor,
  ]);
  expect(mock.put).toHaveBeenLastCalledWith(
    key,
    expect.any(String),
    expect.objectContaining({
      access: "private",
      allowOverwrite: true,
      ifMatch: "storage-version",
    }),
  );
  expect(JSON.parse(blob!)).toEqual({ ...complete, first: other, checked: now });
  expect(await (await advance()).json()).toEqual(expected);
  expect(mock.page).toHaveBeenCalledTimes(2);
  expect(mock.put).toHaveBeenCalledTimes(2);
});

it("stops at the old first envelope across multiple pages and merges files by ID", async () => {
  const recent = { ...file, id: "sent:" + other + ":" + crypto.randomUUID() };
  const updated = { ...file, name: "Revised.pdf" };
  blob = JSON.stringify({ ...complete, checked: now - 60000 });
  mock.page
    .mockResolvedValueOnce(
      Response.json({ first: other, scanned: [other], files: [recent], next: other }),
    )
    .mockResolvedValueOnce(
      Response.json({ ...page, scanned: [first, cursor], files: [updated], next: cursor }),
    );
  expect(await (await advance()).json()).toMatchObject({ more: true, checked: now - 60000 });
  expect(JSON.parse(blob!)).toMatchObject({ first: other, previous: first, after: other });
  expect(await (await advance()).json()).toEqual({
    more: false,
    checked: now,
    files: [updated, recent],
  });
  expect(JSON.parse(blob!)).toMatchObject({ first: other, previous: null, after: null });
});

it("keeps the last successful cursor on throttling, stuck pages, or unrelated files", async () => {
  const initial = JSON.stringify({ ...complete, after: cursor });
  blob = initial;
  mock.page.mockResolvedValueOnce(new Response("private error", { status: 429 }));
  const response = await advance();
  expect(response.status).toBe(429);
  expect(await response.text()).toBe("");
  for (const bad of [
    { next: cursor },
    { first: cursor, scanned: [cursor], files: [], next: cursor },
    { first: other, scanned: [other] },
    { files: [{ ...file, source: "received" }] },
    { files: [{ ...file, id: file.id.replace("sent:", "received:") }] },
  ]) {
    mock.page.mockResolvedValueOnce(Response.json({ ...page, ...bad }));
    expect((await advance()).status).toBe(502);
  }
  expect(blob).toBe(initial);
  expect(mock.put).not.toHaveBeenCalled();
});

it("does not reset a corrupt snapshot or overwrite a concurrent write", async () => {
  blob = JSON.stringify({ error: "private error" });
  const response = await advance();
  expect(response.status).toBe(503);
  expect(await response.text()).toBe("");
  expect(mock.page).not.toHaveBeenCalled();
  expect(mock.put).not.toHaveBeenCalled();
  blob = JSON.stringify(complete);
  mock.put.mockRejectedValueOnce(new BlobPreconditionFailedError());
  expect((await advance()).status).toBe(409);
  mock.head.mockRejectedValueOnce(new BlobNotFoundError());
  mock.put.mockRejectedValueOnce(new Error("already exists"));
  expect((await advance()).status).toBe(409);
  expect(mock.put).toHaveBeenCalledTimes(2);
  expect(blob).toBe(JSON.stringify(complete));
});
