import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, HEAD, POST } from "@/app/api/lead-files/route";
import { prefix } from "@/lib/lead-file-schema";
import { fileHref } from "@/lib/lead-files";

const mocks = vi.hoisted(() => ({
  owner: vi.fn(),
  outreach: vi.fn(),
  list: vi.fn(),
  head: vi.fn(),
  get: vi.fn(),
  grant: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ isOwner: mocks.owner }));
vi.mock("@/lib/hq", () => ({ readOutreach: mocks.outreach }));
vi.mock("@vercel/blob", () => ({
  list: mocks.list,
  head: mocks.head,
  get: mocks.get,
  BlobNotFoundError: class extends Error {},
}));
vi.mock("@vercel/blob/client", () => ({ generateClientTokenFromReadWriteToken: mocks.grant }));

const origin = "https://hq.example.com";
const endpoint = origin + "/api/lead-files";
const lead = "account:team+sales@example.com";
const root = "accounts/team+sales@example.com/";
const file = {
  id: "Proposal.pdf",
  name: "Proposal.pdf",
  type: "application/pdf",
  size: 123,
  createdAt: "2026-12-01T00:00:00.000Z",
};
const submit = (folder: string) =>
  POST(
    new Request(endpoint, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ lead: folder, name: file.name, size: file.size }),
    }),
  );
const preview = (folder = lead, name = file.id, download = false) =>
  origin + fileHref(folder, { ...file, id: name }, download);

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("HQ_MAIL_SENDERS", "Team+Sales@example.com");
  mocks.owner.mockResolvedValue(true);
  mocks.grant.mockResolvedValue("client-grant");
  mocks.head.mockResolvedValue({ size: file.size });
});
afterEach(() => vi.unstubAllEnvs());

it("limits account grants to configured senders, independently of lead records", async () => {
  mocks.outreach.mockResolvedValue([{ id: "account:other@example.com" }]);
  expect((await submit("account:other@example.com")).status).toBe(404);
  expect((await submit(lead)).status).toBe(200);
  expect(mocks.outreach).not.toHaveBeenCalled();
  expect(mocks.grant).toHaveBeenCalledTimes(1);
  expect(mocks.grant).toHaveBeenCalledWith(
    expect.objectContaining({
      pathname: root + file.name,
      allowedContentTypes: ["application/pdf"],
      maximumSizeInBytes: file.size,
      allowOverwrite: false,
      addRandomSuffix: false,
    }),
  );
  expect(prefix("account")).toBe("leads/account/");
  expect(prefix("accounts")).toBe("leads/accounts/");
});

it("rejects noncanonical addresses, encoded separators and nested namespaces before storage", async () => {
  for (const folder of [
    "account:",
    "account:Team@example.com",
    "account:team@example.com/",
    "account:team%2Fsales@example.com",
    "account:../team@example.com",
    "account:team..sales@example.com",
    "account:team\\sales@example.com",
    "account:inquiry:team@example.com",
    "team@example.com",
  ]) {
    expect((await submit(folder)).status).toBe(400);
    expect((await GET(new Request(preview(folder)))).status).toBe(400);
  }
  expect(mocks.grant).not.toHaveBeenCalled();
  expect(mocks.get).not.toHaveBeenCalled();
});

it("requires owner access for all mailbox operations and never lists neighboring files", async () => {
  const url = endpoint + "?" + new URLSearchParams({ lead });
  mocks.owner.mockResolvedValue(false);
  expect((await submit(lead)).status).toBe(401);
  expect((await GET(new Request(url))).status).toBe(401);
  expect((await GET(new Request(preview()))).status).toBe(401);
  expect((await HEAD(new Request(preview(), { method: "HEAD" }))).status).toBe(401);
  for (const fn of [mocks.grant, mocks.list, mocks.get, mocks.head])
    expect(fn).not.toHaveBeenCalled();

  mocks.owner.mockResolvedValue(true);
  mocks.list.mockResolvedValue({
    hasMore: false,
    blobs: [
      root,
      root + "nested/",
      "accounts/team+sales@example.com.org/",
      "accounts/team@example.com/",
    ].map((path) => ({
      pathname: path + file.name,
      size: file.size,
      uploadedAt: new Date(file.createdAt),
    })),
  });
  expect(await (await GET(new Request(url))).json()).toEqual([file]);
  expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ prefix: root }));
});

it.each([
  [lead, file.name, "application/pdf", "inline"],
  ["studio", "Photo.JPEG", "image/jpeg", "inline"],
  ["inquiry:40483be2-1452-47bd-b77b-00e27fcb934d", "Logo.png", "image/png", "inline"],
  ["mail-3b6546b1-2456-4e1c-9028-13a17be2216d", "Map.webp", "image/webp", "inline"],
  [lead, "Clip.webm", "video/webm", "inline"],
  [lead, "Notes.txt", "text/plain", "attachment"],
])(
  "preserves private preview and download headers for %s / %s",
  async (folder, name, type, mode) => {
    mocks.get.mockResolvedValue({
      stream: new Response("private bytes").body,
      headers: new Headers({ "content-type": "text/html" }),
    });
    const url = preview(folder, name);
    const response = await GET(new Request(url));
    const head = await HEAD(new Request(url, { method: "HEAD" }));
    for (const r of [response, head]) {
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toBe(type);
      expect(r.headers.get("content-disposition")).toMatch(new RegExp("^" + mode + ";"));
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(r.headers.get("content-security-policy")).toContain("default-src 'none'");
      expect(r.headers.get("cross-origin-resource-policy")).toBe("same-origin");
      expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    }
    expect(mocks.get).toHaveBeenCalledWith(
      prefix(folder) + name,
      expect.objectContaining({ access: "private" }),
    );
    expect(head.body).toBeNull();
    expect(await response.text()).toBe("private bytes");
    const download = await HEAD(new Request(preview(folder, name, true), { method: "HEAD" }));
    expect(download.headers.get("content-disposition")).toMatch(/^attachment;/);
  },
);

it("never previews active formats", async () => {
  for (const name of ["image.svg", "index.html", "payload.pdf.html"]) {
    expect((await GET(new Request(preview(lead, name)))).status).toBe(400);
  }
  expect(mocks.get).not.toHaveBeenCalled();
});
