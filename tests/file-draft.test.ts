import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/file-draft/route";
import { maxAttachmentBytes } from "@/lib/compose-schema";

const mock = vi.hoisted(() => ({
  owner: vi.fn(),
  catalog: vi.fn(),
  put: vi.fn(),
  head: vi.fn(),
  fetch: vi.fn(),
  sent: vi.fn(),
  received: vi.fn(),
  attachment: vi.fn(),
  send: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ isOwner: mock.owner }));
vi.mock("@/lib/env", () => ({ env: () => ({ RESEND_API_KEY: "test" }) }));
vi.mock("@/lib/account-file-backend", () => ({ listAccountFiles: mock.catalog }));
vi.mock("@vercel/blob", () => ({
  put: mock.put,
  head: mock.head,
  get: async () => null,
  BlobPreconditionFailedError: class extends Error {},
}));
vi.mock("resend", () => ({
  Resend: class {
    emails = {
      get: mock.sent,
      send: mock.send,
      attachments: { get: mock.attachment },
      receiving: { get: mock.received, attachments: { get: mock.attachment } },
    };
  },
}));

const origin = "https://hq.example.org";
const from = "adam@riseswfl.com";
const certivo = "info@certivo.tools";
const stored = {
  id: "accounts/info@riseswfl.com/Original.pdf",
  name: "Label.pdf",
  account: "info@riseswfl.com",
  size: 4,
};
const message = crypto.randomUUID();
const file = crypto.randomUUID();
const received = "received:" + message + ":" + file;
const sent = "sent:" + message + ":" + file;
const envelope = { id: message, from: "Adam <" + from + ">", to: [from], received_for: [certivo] };
const metadata = {
  id: file,
  filename: "Résumé.pdf",
  size: 4,
  download_url: "https://cdn.resend.app/attachment",
};

function post(body: unknown = { id: stored.id, from }, headers: Record<string, string> = {}) {
  return POST(
    new Request(origin + "/api/file-draft", {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mock.fetch);
  vi.stubEnv("HQ_MAIL_SENDERS", "");
  mock.owner.mockResolvedValue(true);
  mock.catalog.mockResolvedValue({ files: [stored], overrides: [] });
  mock.head.mockResolvedValue({ size: 4 });
  mock.put.mockImplementation(async (pathname: string) => ({ pathname }));
  mock.sent.mockResolvedValue({ data: envelope });
  mock.received.mockResolvedValue({ data: envelope });
  mock.attachment.mockResolvedValue({ data: metadata });
  mock.fetch.mockImplementation(async () => new Response("file"));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  expect(mock.send).not.toHaveBeenCalled();
});

it("accepts only owner requests with a single safe file ID and an allowed sender", async () => {
  mock.owner.mockResolvedValueOnce(false);
  expect((await post()).status).toBe(401);
  expect((await post(undefined, { origin: "https://foreign.example" })).status).toBe(403);
  expect((await post(undefined, { "content-type": "text/plain" })).status).toBe(415);
  for (const body of [
    { id: stored.id, from, to: "recipient@example.org" },
    { id: stored.id, from, action: "send" },
    { id: "accounts/../example.pdf", from },
    { id: "leads/lead/unsafe.html", from },
    { id: "received:missing", from },
  ])
    expect((await post(body)).status).toBe(400);
  expect((await post({ id: stored.id, from: "unknown@riseswfl.com" })).status).toBe(403);
  expect(mock.catalog).not.toHaveBeenCalled();
  expect(mock.put).not.toHaveBeenCalled();
});

it("reuses a private object and its real filename for a blank, unsent human-address draft", async () => {
  const result = await post();
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toContain("no-store");
  const { draftId } = await result.json();
  expect(draftId).toMatch(/^[0-9a-f-]{36}$/);
  expect(mock.head).toHaveBeenCalledWith(stored.id);
  expect(mock.put).toHaveBeenCalledTimes(1);
  const [path, body, options] = mock.put.mock.calls[0];
  expect(path).toBe("mail-drafts/" + draftId + ".json");
  expect(options).toMatchObject({ access: "private", allowOverwrite: false });
  expect(JSON.parse(body)).toMatchObject({
    status: "open",
    draft: {
      id: draftId,
      from,
      to: "",
      subject: "",
      body: "",
      lead: "account:info@riseswfl.com",
      attachments: ["Original.pdf"],
    },
  });
});

it("requires an existing, nonempty, in-limit object and respects reassignment to a different project or review", async () => {
  const request = { id: stored.id, from: certivo };
  expect((await post(request)).status).toBe(403);
  mock.catalog.mockResolvedValueOnce({
    files: [],
    overrides: [{ id: stored.id, account: certivo }],
  });
  expect((await post(request)).status).toBe(404);
  for (const size of [0, maxAttachmentBytes + 1]) {
    mock.catalog.mockResolvedValueOnce({ files: [{ ...stored, size }], overrides: [] });
    expect((await post()).status).toBe(size ? 413 : 400);
  }
  mock.catalog.mockResolvedValueOnce({
    files: [stored],
    overrides: [{ id: stored.id, account: "" }],
  });
  expect((await post()).status).toBe(409);
  expect(mock.put).not.toHaveBeenCalled();
  mock.catalog.mockResolvedValue({
    files: [stored],
    overrides: [{ id: stored.id, account: certivo }],
  });
  expect((await post()).status).toBe(403);
  expect((await post(request)).status).toBe(200);
});

it.each([
  [received, certivo],
  [sent, from],
])("copies only the original attachment for %s into its own private draft", async (id, sender) => {
  const response = await post({ id, from: sender });
  expect(response.status).toBe(200);
  const { draftId } = await response.json();
  const path = "leads/mail-" + draftId + "/" + metadata.filename;
  expect(mock.attachment).toHaveBeenCalledWith({ emailId: message, id: file });
  expect(mock.put).toHaveBeenCalledWith(
    path,
    Buffer.from("file"),
    expect.objectContaining({
      access: "private",
      allowOverwrite: false,
      addRandomSuffix: false,
      contentType: "application/pdf",
    }),
  );
  expect(mock.head).toHaveBeenCalledWith(path);
  expect(JSON.parse(mock.put.mock.calls[1][1])).toMatchObject({
    status: "open",
    draft: {
      id: draftId,
      from: sender,
      to: "",
      lead: "",
      attachments: [metadata.filename],
    },
  });
});

it("scopes by received_for or original sender, denies ambiguous accounts and honors explicit overrides", async () => {
  expect((await post({ id: received, from })).status).toBe(403);
  expect((await post({ id: sent, from: certivo })).status).toBe(403);
  mock.received.mockResolvedValueOnce({ data: { ...envelope, received_for: [certivo, from] } });
  expect((await post({ id: received, from })).status).toBe(409);
  mock.received.mockResolvedValueOnce({
    data: { ...envelope, received_for: ["support@kynomy.axtevi.com"] },
  });
  expect((await post({ id: received, from: "support@mail.axtevi.com" })).status).toBe(403);
  expect(mock.attachment).not.toHaveBeenCalled();
  mock.catalog.mockResolvedValueOnce({ files: [], overrides: [{ id: received, account: from }] });
  expect((await post({ id: received, from })).status).toBe(200);
});

it("rejects unsupported or incomplete email attachments without writing any files", async () => {
  for (const change of [
    { filename: "script.html" },
    { id: message },
    { size: 0 },
    { size: maxAttachmentBytes + 1 },
    { size: 3 },
    { size: 5 },
  ]) {
    mock.attachment.mockResolvedValueOnce({ data: { ...metadata, ...change } });
    expect((await post({ id: sent, from })).status).toBeGreaterThanOrEqual(400);
  }
  expect(mock.put).not.toHaveBeenCalled();
});
