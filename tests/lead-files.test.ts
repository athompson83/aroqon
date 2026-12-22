import { beforeEach, expect, it, vi } from "vitest";
import { GET, HEAD, POST } from "@/app/api/lead-files/route";
import { filename, fileType, maxFileSize, prefix } from "@/lib/lead-file-schema";

const mocks = vi.hoisted(() => ({
  isOwner: vi.fn(),
  readOutreach: vi.fn(),
  list: vi.fn(),
  head: vi.fn(),
  get: vi.fn(),
  grant: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ isOwner: mocks.isOwner }));
vi.mock("@/lib/hq", () => ({ readOutreach: mocks.readOutreach }));
vi.mock("@vercel/blob", () => ({
  list: mocks.list,
  head: mocks.head,
  get: mocks.get,
  BlobNotFoundError: class extends Error {},
}));
vi.mock("@vercel/blob/client", () => ({ generateClientTokenFromReadWriteToken: mocks.grant }));

const origin = "https://hq.example.com";
const endpoint = origin + "/api/lead-files";
const input = { lead: "studio", name: "Spot.mp4", size: 14 };
const files = endpoint + "?lead=studio";
const video = files + "&file=Spot.mp4";
const path = "leads/studio/Spot.mp4";

function submit(body: unknown = input, headers: Record<string, string> = {}) {
  return POST(
    new Request(endpoint, {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
}

function privateResponse(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.isOwner.mockResolvedValue(true);
  mocks.readOutreach.mockResolvedValue([{ id: input.lead }]);
  mocks.head.mockResolvedValue({ size: input.size });
});

it("requires owner access before listing, opening, inspecting or uploading files", async () => {
  mocks.isOwner.mockResolvedValue(false);
  privateResponse(await GET(new Request(files)), 401);
  privateResponse(await GET(new Request(video)), 401);
  privateResponse(await HEAD(new Request(video, { method: "HEAD" })), 401);
  privateResponse(await submit(), 401);
  for (const fn of [mocks.readOutreach, mocks.list, mocks.get, mocks.head, mocks.grant])
    expect(fn).not.toHaveBeenCalled();
});

it("allows only supported filenames within the requested lead's directory", async () => {
  expect(filename.parse("Dîner (v2).MP4")).toBe("Dîner (v2).MP4");
  expect(fileType("Dîner (v2).MP4")).toBe("video/mp4");
  expect(fileType("file.constructor")).toBe("");
  for (const name of [
    "../Spot.mp4",
    "sub/Spot.mp4",
    "sub\\x.zip",
    "%2e%2e%2fkit.zip",
    "a\nb.zip",
    "x.html",
    "a.mp4.svg",
  ]) {
    privateResponse(await GET(new Request(files + "&file=" + encodeURIComponent(name))), 400);
    privateResponse(await submit({ ...input, name }), 400);
  }
  privateResponse(await GET(new Request(endpoint + "?lead=..%2Fstudio")), 400);
  expect(mocks.list).not.toHaveBeenCalled();
  expect(mocks.get).not.toHaveBeenCalled();
  expect(mocks.grant).not.toHaveBeenCalled();
});

it("keeps inquiries separate from prospects with the same id", () => {
  const id = "40483be2-1452-47bd-b77b-00e27fcb934d";
  expect(prefix(id)).toBe("leads/" + id + "/");
  expect(prefix("inquiry:" + id)).toBe("inquiries/" + id + "/");
  expect(() => prefix("inquiry:../studio")).toThrow();
});

it("lists only this lead's files across pages without exposing storage URLs", async () => {
  const uploadedAt = new Date("2026-12-01T00:00:00.000Z");
  const blob = (pathname: string, size = 5) => ({ pathname, size, uploadedAt, url: "private" });
  mocks.list
    .mockResolvedValueOnce({
      blobs: [
        blob("leads/studio/kit.zip"),
        blob("leads/studio-b/secret.pdf"),
        blob("leads/studio/nested/secret.pdf"),
      ],
      hasMore: true,
      cursor: "next",
    })
    .mockResolvedValueOnce({ blobs: [blob(path, 14)], hasMore: false });
  const res = await GET(new Request(files));
  privateResponse(res, 200);
  expect(mocks.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ prefix: "leads/studio/", cursor: "next" }),
  );
  expect(await res.json()).toEqual([
    {
      id: "Spot.mp4",
      name: "Spot.mp4",
      type: "video/mp4",
      size: 14,
      createdAt: uploadedAt.toISOString(),
    },
    {
      id: "kit.zip",
      name: "kit.zip",
      type: "application/zip",
      size: 5,
      createdAt: uploadedAt.toISOString(),
    },
  ]);
});

it("issues a short-lived grant constrained to one file, size and media type", async () => {
  const start = Date.now();
  mocks.grant.mockResolvedValue("client-grant");
  const res = await submit();
  privateResponse(res, 200);
  expect(await res.json()).toEqual({ token: "client-grant" });
  const [grant] = mocks.grant.mock.calls[0];
  expect(grant).toMatchObject({
    pathname: path,
    maximumSizeInBytes: input.size,
    allowedContentTypes: ["video/mp4"],
    allowOverwrite: false,
    addRandomSuffix: false,
  });
  expect(grant.validUntil).toBeGreaterThan(start);
  expect(grant.validUntil).toBeLessThanOrEqual(Date.now() + 15 * 60_000);
});

it("denies foreign origins, invalid uploads and unknown leads before generating grants", async () => {
  privateResponse(await submit(input, { origin: "https://elsewhere.example" }), 403);
  privateResponse(await submit(input, { "content-type": "text/plain" }), 403);
  privateResponse(await submit(input, { "content-length": "5000" }), 413);
  for (const size of [0, 1.5, maxFileSize + 1])
    privateResponse(await submit({ ...input, size }), 400);
  privateResponse(await submit({ ...input, allowOverwrite: true }), 400);
  privateResponse(await submit({ ...input, lead: "missing" }), 404);
  expect(mocks.grant).not.toHaveBeenCalled();
});

it("does not expose storage errors to the client", async () => {
  mocks.grant.mockRejectedValue(new Error("internal provider details"));
  const res = await submit();
  privateResponse(res, 503);
  expect(await res.text()).toBe("");
});

it.each([
  [video, "video/mp4", "inline", "Spot.mp4"],
  [video + "&download=1", "video/mp4", "attachment", "Spot.mp4"],
  [files + "&file=Media%20Kit.zip", "application/zip", "attachment", "Media Kit.zip"],
])("streams protected bytes with the correct disposition for %s", async (url, type, mode, name) => {
  mocks.get.mockResolvedValue({
    stream: new Response("payload").body,
    headers: new Headers({ "content-length": "7" }),
  });
  const res = await GET(new Request(url));
  privateResponse(res, 200);
  expect(mocks.get).toHaveBeenCalledWith(
    "leads/studio/" + name,
    expect.objectContaining({ access: "private" }),
  );
  expect(res.headers.get("content-type")).toBe(type);
  expect(res.headers.get("content-disposition")).toContain(mode + '; filename="' + name + '"');
  expect(await res.text()).toBe("payload");
});

it("serves HEAD without loading file contents", async () => {
  const res = await HEAD(new Request(video, { method: "HEAD" }));
  privateResponse(res, 200);
  expect(res.headers.get("content-length")).toBe("14");
  expect(res.headers.get("accept-ranges")).toBe("bytes");
  expect(res.body).toBeNull();
  expect(mocks.get).not.toHaveBeenCalled();
});

it("forwards a video seek and preserves the partial response", async () => {
  const range = "bytes=6-9";
  mocks.get.mockResolvedValue({
    stream: new Response("6789").body,
    headers: new Headers({ "content-length": "4", "content-range": "bytes 6-9/14" }),
  });
  const res = await GET(new Request(video, { headers: { range } }));
  privateResponse(res, 206);
  expect(mocks.get).toHaveBeenCalledWith(
    path,
    expect.objectContaining({ access: "private", headers: { Range: range } }),
  );
  expect(res.headers.get("content-range")).toBe("bytes 6-9/14");
  expect(res.headers.get("content-length")).toBe("4");
  expect(await res.text()).toBe("6789");
});

it("rejects unsatisfiable or malformed ranges without reading the blob", async () => {
  for (const range of ["bytes=14-", "bytes=9-6", "bytes=-0", "bytes=1-2,5-6", "bytes=-"]) {
    const res = await GET(new Request(video, { headers: { range } }));
    privateResponse(res, 416);
    expect(res.headers.get("content-range")).toBe("bytes */14");
  }
  expect(mocks.get).not.toHaveBeenCalled();
});

it("only permits a valid draft UUID as an unlinked mail folder", async () => {
  const lead = "mail-3b6546b1-2456-4e1c-9028-13a17be2216d";
  const response = await submit({ ...input, lead });
  expect(response.status).toBe(200);
  expect(mocks.grant).toHaveBeenCalledWith(
    expect.objectContaining({ pathname: "leads/" + lead + "/Spot.mp4", allowOverwrite: false }),
  );
  expect((await submit({ ...input, lead: "mail-random" })).status).toBe(404);
});
