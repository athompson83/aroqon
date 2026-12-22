import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/mail-attachments/route";

const mock = vi.hoisted(() => ({
  owner: vi.fn(),
  fetch: vi.fn(),
  sent: { get: vi.fn(), list: vi.fn() },
  received: { get: vi.fn(), list: vi.fn() },
}));
vi.mock("@/lib/auth", () => ({ isOwner: mock.owner }));
vi.mock("@/lib/env", () => ({ env: () => ({ RESEND_API_KEY: "test" }) }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { attachments: mock.sent, receiving: { attachments: mock.received } };
  },
}));
const mail = "01964149-0871-7e58-9a19-e28bfc53eb58";
const file = "ae4bbdd5-40c8-427a-b24e-e27c239902ec";
const base = "https://hq.example.com/api/mail-attachments?id=" + mail;
const attachment = {
  id: file,
  filename: "Proposal.pdf",
  size: 4,
  download_url: "https://cdn.resend.app/files?token=private",
};
const endpoint = base + "&direction=sent&file=" + file;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mock.fetch);
  mock.owner.mockResolvedValue(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("requires an owner and rejects ambiguous or invalid inputs before reading files", async () => {
  mock.owner.mockResolvedValueOnce(false);
  expect((await GET(new Request(endpoint))).status).toBe(401);
  expect(
    (await GET(new Request(endpoint, { headers: { origin: "https://elsewhere.example" } }))).status,
  ).toBe(403);
  for (const url of [
    endpoint + "&file=" + file,
    base + "&direction=other",
    base + "&direction=received&file=x",
    endpoint + "&url=remote",
  ]) {
    expect((await GET(new Request(url))).status).toBe(400);
  }
  expect(mock.sent.get).not.toHaveBeenCalled();
  expect(mock.received.get).not.toHaveBeenCalled();
  expect(mock.fetch).not.toHaveBeenCalled();
});
it.each(["sent", "received"] as const)(
  "lists %s metadata without exposing signed URLs or fetching file bytes",
  async (direction) => {
    mock[direction].list.mockResolvedValue({ data: { data: [attachment], has_more: false } });
    const result = await GET(new Request(base + "&direction=" + direction));
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(await result.json()).toEqual([{ id: file, size: 4, name: "Proposal.pdf" }]);
    expect(mock[direction].list).toHaveBeenCalledWith(expect.objectContaining({ emailId: mail }));
    expect(mock.fetch).not.toHaveBeenCalled();
  },
);
it.each(["sent", "received"] as const)(
  "streams a private %s file as a download with sanitized headers",
  async (direction) => {
    mock[direction].get.mockResolvedValue({
      data: { ...attachment, filename: '../Test"\r\n.x.pdf' },
    });
    mock.fetch.mockResolvedValue(
      new Response("file", { headers: { "content-type": "text/html" } }),
    );
    const r = await GET(new Request(base + "&direction=" + direction + "&file=" + file));
    expect(mock[direction].get).toHaveBeenCalledWith({ emailId: mail, id: file });
    expect(mock.fetch).toHaveBeenCalledWith(
      new URL(attachment.download_url),
      expect.objectContaining({ redirect: "error", cache: "no-store" }),
    );
    expect(await r.text()).toBe("file");
    expect(r.headers.get("content-type")).toBe("application/octet-stream");
    expect(r.headers.get("content-disposition")).toContain('attachment; filename="_Test___.x.pdf"');
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  },
);
it("refuses invalid CDN targets, wrong IDs and upstream errors", async () => {
  for (const invalid of [
    { id: mail },
    { download_url: "https://cdn.resend.app.example/files" },
    { download_url: "http://cdn.resend.app/files" },
  ]) {
    mock.sent.get.mockResolvedValue({ data: { ...attachment, ...invalid } });
    expect((await GET(new Request(endpoint))).status).toBe(502);
  }
  expect(mock.fetch).not.toHaveBeenCalled();
  mock.sent.get.mockRejectedValue(new Error("internal provider details"));
  const r = await GET(new Request(endpoint));
  expect(r.status).toBe(502);
  expect(await r.text()).toBe("");
});
