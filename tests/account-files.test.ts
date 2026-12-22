import { beforeEach, expect, it, vi } from "vitest";
import { BlobNotFoundError, BlobPreconditionFailedError } from "@vercel/blob";
import { GET, POST } from "@/app/api/account-files/route";
import { catalog, fileChange, folderPath } from "@/lib/account-files";

const mock = vi.hoisted(() => ({
  owner: vi.fn(),
  head: vi.fn(),
  get: vi.fn(),
  list: vi.fn(),
  put: vi.fn(),
  drafts: vi.fn(),
  outreach: vi.fn(),
  inquiries: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ isOwner: mock.owner }));
vi.mock("@/lib/hq", () => ({ readOutreach: mock.outreach, readPartnerships: mock.inquiries }));
vi.mock("@/lib/compose-backend", () => ({ draftIndex: mock.drafts }));
vi.mock("@vercel/blob", () => ({
  head: mock.head,
  get: mock.get,
  list: mock.list,
  put: mock.put,
  BlobNotFoundError: class extends Error {},
  BlobPreconditionFailedError: class extends Error {},
}));

const origin = "https://hq.example.org";
const url = origin + "/api/account-files";
const index = "file-organization/index.json";
const account = "info@riseswfl.com";
const promotions = "promotions@theresuscitationist.com";
const id = "accounts/" + account + "/Proposal.pdf";
const draft = "01964149-0871-7e58-9a19-e28bfc53eb58";
const inquiry = "dbb9fa6d-0638-4a41-b570-c7a2b74385b2";
const change = { id, account, name: "Proposal.pdf", folder: "Proposals" };
const body = { revision: "new", changes: [change] };
const blob = (pathname: string) => ({
  pathname,
  uploadedAt: new Date(),
  size: 145,
  url: "private-data",
});
const read = () => GET(new Request(url));
function submit(input: unknown = body, headers: Record<string, string> = {}) {
  return POST(
    new Request(url, {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...headers },
      body: JSON.stringify(input),
    }),
  );
}
function existing(value: unknown = { overrides: [change] }) {
  mock.head.mockResolvedValue({ etag: "v1" });
  mock.get.mockImplementation(async () => ({
    blob: { etag: 'W/"other"' },
    stream: Response.json(value).body,
  }));
}
beforeEach(() => {
  vi.resetAllMocks();
  mock.owner.mockResolvedValue(true);
  mock.head.mockRejectedValue(new BlobNotFoundError());
  mock.list.mockResolvedValue({ blobs: [] });
  mock.put.mockResolvedValue({ etag: "v2" });
  mock.drafts.mockResolvedValue({ accounts: {}, drafts: [] });
  mock.inquiries.mockResolvedValue([]);
  mock.outreach.mockResolvedValue([]);
});

it("requires the owner and same origin, with no access to storage on invalid requests", async () => {
  mock.owner.mockResolvedValue(false);
  expect((await read()).status).toBe(401);
  expect((await submit()).status).toBe(401);
  mock.owner.mockResolvedValue(true);
  expect(
    (await GET(new Request(url, { headers: { "sec-fetch-site": "cross-site" } }))).status,
  ).toBe(403);
  expect((await submit(body, { origin: "https://foreign.example" })).status).toBe(403);
  expect((await submit(body, { "content-type": "text/plain" })).status).toBe(415);
  expect((await submit(body, { "content-length": "512001" })).status).toBe(413);
  for (const changes of [
    [],
    [change, change],
    [{ ...change, account: "other@unknown.example" }],
    [{ ...change, id: "leads/lead/../secret.pdf" }],
    [{ ...change, folder: "../private" }],
    [{ ...change, name: "A\nB.pdf" }],
    [{ ...change, body: "private-data" }],
  ])
    expect((await submit({ ...body, changes })).status).toBe(400);
  for (const fn of [mock.head, mock.list, mock.get, mock.put]) expect(fn).not.toHaveBeenCalled();
});

it("lists pages of metadata with the best known mailbox, never file bytes or private notes", async () => {
  mock.list.mockImplementation(async ({ prefix, cursor }) => {
    if (prefix === "accounts/") return { blobs: [blob(id)] };
    if (prefix === "inquiries/") return { blobs: [blob("inquiries/" + inquiry + "/Ad.mp4")] };
    if (!cursor)
      return {
        blobs: [blob("leads/shop/Kit.pdf"), blob("leads/shop/Terms.pdf")],
        hasMore: true,
        cursor: "more",
      };
    return {
      blobs: [
        blob("leads/mail-" + draft + "/Invoice.pdf"),
        blob("leads/mail-" + inquiry + "/Other.pdf"),
      ],
    };
  });
  mock.outreach.mockResolvedValue([
    { id: "shop", company: "Shop", name: "Pat", note: "private-data" },
  ]);
  mock.inquiries.mockResolvedValue([
    { id: inquiry, company: "AdCo", name: "Sam", message: "private-data" },
  ]);
  mock.drafts.mockResolvedValue({
    accounts: { [draft]: "Info@Certivo.Tools" },
    drafts: [
      {
        id: "other",
        lead: "shop",
        from: account,
        attachments: ["Terms.pdf"],
        subject: "Terms",
        body: "private-data",
      },
    ],
  });
  const response = await read();
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const result = await response.json();
  expect(JSON.stringify(result)).not.toContain("private-data");
  const { files } = catalog.parse(result);
  expect(result).toMatchObject({ warnings: [], overrides: [], revision: "new" });
  expect(files).toHaveLength(6);
  expect(files).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id, source: "upload", account, folder: "Uploads" }),
      expect.objectContaining({
        name: "Ad.mp4",
        source: "inquiry",
        account: promotions,
        context: "AdCo · Sam",
      }),
      expect.objectContaining({
        name: "Kit.pdf",
        source: "lead",
        account: promotions,
        context: "Shop · Pat",
      }),
      expect.objectContaining({ name: "Terms.pdf", source: "lead", account }),
      expect.objectContaining({
        name: "Invoice.pdf",
        source: "draft",
        account: "info@certivo.tools",
      }),
      expect.objectContaining({ name: "Other.pdf", source: "draft", account: "" }),
    ]),
  );
  expect(mock.get).not.toHaveBeenCalled();
  expect(mock.put).not.toHaveBeenCalled();
});

it("keeps ambiguous senders in review and returns saved labels separately from original metadata", async () => {
  const path = "leads/shop/Kit.pdf";
  const label = { ...change, id: path };
  existing({ overrides: [label] });
  mock.list.mockImplementation(async ({ prefix }) => ({
    blobs: prefix === "leads/" ? [blob(path)] : [],
  }));
  mock.drafts.mockResolvedValue({
    accounts: {},
    drafts: [account, promotions].map((from, i) => ({
      id: String(i),
      lead: "shop",
      from,
      attachments: ["Kit.pdf"],
      subject: "Kit",
    })),
  });
  const result = catalog.parse(await (await read()).json());
  expect(result.files).toMatchObject([{ id: path, account: "", folder: "Leads", name: "Kit.pdf" }]);
  expect(result.overrides).toEqual([label]);
  expect(result.revision).toBe("v1");
  expect(mock.drafts).toHaveBeenCalledTimes(1);
  expect(mock.put).not.toHaveBeenCalled();
});

it("keeps valid files visible with warnings if a listing or context lookup fails", async () => {
  mock.list.mockImplementation(async ({ prefix }) => {
    if (prefix === "accounts/") throw new Error("private-data");
    if (prefix === "leads/")
      return { blobs: [blob("leads/shop/Kit.pdf"), blob("leads/shop/nested/Kit.pdf")] };
    return { blobs: [] };
  });
  mock.outreach.mockRejectedValue(new Error("private-data"));
  const result = await (await read()).json();
  expect(result.files).toHaveLength(1);
  expect(result.warnings.length).toBeGreaterThan(0);
  expect(JSON.stringify(result)).not.toContain("private-data");
});

it("creates a private index without overwriting and merges labels using the HEAD version", async () => {
  expect(await (await submit()).json()).toEqual({
    revision: "v2",
    overrides: [change],
    folders: [],
  });
  expect(mock.put).toHaveBeenCalledExactlyOnceWith(
    index,
    expect.any(String),
    expect.objectContaining({ access: "private", allowOverwrite: false, addRandomSuffix: false }),
  );
  expect(JSON.parse(mock.put.mock.calls[0][1])).toEqual({ overrides: [change], folders: [] });
  existing();
  const mail = { ...change, id: "received:" + draft + ":" + inquiry };
  const response = await submit({ revision: "v1", changes: [mail] });
  expect(await response.json()).toEqual({ revision: "v2", overrides: [change, mail], folders: [] });
  expect(mock.head.mock.invocationCallOrder[1]).toBeLessThan(mock.get.mock.invocationCallOrder[0]);
  expect(mock.get).toHaveBeenCalledWith(index, { access: "private", useCache: false });
  expect(mock.put).toHaveBeenLastCalledWith(
    index,
    expect.any(String),
    expect.objectContaining({ access: "private", ifMatch: "v1", allowOverwrite: true }),
  );
  expect(JSON.parse(mock.put.mock.calls[1][1])).toEqual({ overrides: [change, mail], folders: [] });
});

it("detects concurrent creation even when storage returns a generic already-exists error", async () => {
  existing();
  mock.head.mockRejectedValueOnce(new BlobNotFoundError());
  mock.put.mockRejectedValueOnce(new Error("private-data"));
  const response = await submit();
  expect(response.status).toBe(409);
  expect(await response.text()).not.toContain("private-data");
  expect(mock.put).toHaveBeenCalledTimes(1);
});

it("rejects stale revisions, simultaneous writes and corrupt metadata without resetting the index", async () => {
  existing();
  expect((await submit()).status).toBe(409);
  expect(mock.put).not.toHaveBeenCalled();
  mock.put.mockRejectedValueOnce(new BlobPreconditionFailedError());
  expect((await submit({ ...body, revision: "v1" })).status).toBe(409);
  existing({ overrides: [{ private: "private-data" }] });
  const response = await submit({ ...body, revision: "v1" });
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private-data");
  expect(mock.put).toHaveBeenCalledTimes(1);
});

it("creates private nested folders on an empty account without creating blob directories", async () => {
  const create = { account, path: "Proposals/2019/Archive" };
  const response = await submit({ revision: "new", create });
  expect(await response.json()).toEqual({ revision: "v2", folders: [create], overrides: [] });
  expect(mock.put).toHaveBeenCalledExactlyOnceWith(
    index,
    expect.any(String),
    expect.objectContaining({ access: "private", allowOverwrite: false, addRandomSuffix: false }),
  );
  const stored = JSON.parse(mock.put.mock.calls[0][1]);
  expect(stored).toEqual({ folders: [create], overrides: [] });
  existing(stored);
  expect(catalog.parse(await (await read()).json())).toMatchObject({
    files: [],
    overrides: [],
    folders: [create],
  });
});

it("preserves older file labels and other accounts' folders on both types of edits", async () => {
  const create = { account, path: "Partnerships/Example/Proposals" };
  existing({ overrides: [change] });
  expect((await (await read()).json()).folders).toEqual([]);
  const saved = await (await submit({ create, revision: "v1" })).json();
  expect(saved).toEqual({ folders: [create], revision: "v2", overrides: [change] });
  existing({ overrides: [change], folders: saved.folders });
  const next = { ...create, account: promotions };
  const folders = [create, next];
  expect(await (await submit({ create: next, revision: "v1" })).json()).toEqual({
    revision: "v2",
    folders,
    overrides: [change],
  });
  existing({ overrides: [change], folders });
  const moved = { ...change, folder: "Partnerships/Example/Proposals" };
  expect(await (await submit({ changes: [moved], revision: "v1" })).json()).toEqual({
    folders,
    revision: "v2",
    overrides: [moved],
  });
  expect(JSON.parse(mock.put.mock.calls[2][1])).toEqual({ overrides: [moved], folders });
  expect(mock.put.mock.calls.every(([, , options]) => options.ifMatch === "v1")).toBe(true);
});

it("makes duplicate creates idempotent without permitting stale additions", async () => {
  const item = { account, path: "Partners/ABC" };
  existing({ overrides: [change], folders: [item] });
  for (const revision of ["v1", "new"]) {
    const response = await submit({ revision, create: { account, path: "Partners / ABC" } });
    expect(await response.json()).toEqual({ revision: "v1", folders: [item], overrides: [change] });
  }
  expect(
    (await submit({ revision: "new", create: { ...item, path: "Partners/DEF" } })).status,
  ).toBe(409);
  expect(mock.put).not.toHaveBeenCalled();
  mock.put.mockRejectedValueOnce(new BlobPreconditionFailedError());
  expect((await submit({ revision: "v1", create: { ...item, path: "Partners/GHI" } })).status).toBe(
    409,
  );
});

it("enforces safe nested paths, limits, and mandatory nonempty accounts for standalone folders", async () => {
  const maxPath = Array(8).fill("a".repeat(80)).join("/");
  expect(folderPath.parse(maxPath)).toBe(maxPath);
  expect(fileChange.parse({ ...change, folder: "", account: "" })).toMatchObject({
    folder: "",
    account: "",
  });
  for (const path of [
    "/a",
    "a/",
    "a//b",
    "a/ /b",
    "a/./b",
    "a/../b",
    "..",
    "a/ . ",
    "./a",
    "a\\b",
    "a/\tb",
    "a\n",
    "a/\u0000b",
    "a/\u202eb",
    "a/\u2028b",
    "a".repeat(81),
    Array(9).fill("a").join("/"),
  ]) {
    expect(folderPath.safeParse(path).success).toBe(false);
    expect(fileChange.safeParse({ ...change, folder: path }).success).toBe(false);
  }
  const item = { account, path: "Partners/ABC" };
  for (const create of [
    { ...item, account: "" },
    { ...item, account: "user@notriseswfl.com" },
    { ...item, path: "" },
    { ...item, path: "a//b" },
    { ...item, unknown: 42 },
  ]) {
    expect((await submit({ revision: "new", create })).status).toBe(400);
  }
  expect((await submit({ ...body, create: item })).status).toBe(400);
  expect(
    (await submit({ revision: "new", create: item }, { origin: "https://elsewhere.example" }))
      .status,
  ).toBe(403);
  mock.owner.mockResolvedValueOnce(false);
  expect((await submit({ revision: "new", create: item })).status).toBe(401);
  expect(mock.head).not.toHaveBeenCalled();
  expect(mock.put).not.toHaveBeenCalled();
});
