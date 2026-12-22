import { beforeEach, describe, it, expect, vi } from "vitest";
import { GET, POST } from "@/app/api/mail-drafts/route";
import { maxAttachmentBytes, type MailDraft } from "@/lib/compose-schema";

const mock = vi.hoisted(() => ({
  blobs: new Map<string, { value: string; etag: string }>(),
  owner: vi.fn(async () => true),
  send: vi.fn(),
  head: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ isOwner: mock.owner }));
vi.mock("@/lib/env", () => ({ env: () => ({ RESEND_API_KEY: "test" }) }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: mock.send };
  },
}));
vi.mock("@vercel/blob", () => {
  class BlobPreconditionFailedError extends Error {}
  return {
    BlobPreconditionFailedError,
    BlobNotFoundError: class extends Error {},
    head: async (path: string) => {
      if (!path.startsWith("mail-drafts/")) return mock.head(path);
      const row = mock.blobs.get(path);
      return row ? { size: row.value.length, etag: row.etag } : null;
    },
    list: async ({ prefix }: { prefix: string }) => ({
      blobs: [...mock.blobs]
        .filter(([name]) => name.startsWith(prefix))
        .map(([pathname, row]) => ({ pathname, size: row.value.length })),
    }),
    get: async (path: string, { access }: { access: string }) => {
      expect(access).toBe("private");
      const row = mock.blobs.get(path);
      return row
        ? {
            stream: new Response(row.value).body,
            blob: { size: row.value.length, etag: 'W/"' + row.etag + '"' },
          }
        : null;
    },
    put: async (
      path: string,
      value: string,
      options: { access: string; ifMatch?: string; allowOverwrite?: boolean },
    ) => {
      expect(options.access).toBe("private");
      if (options.ifMatch !== mock.blobs.get(path)?.etag) throw new BlobPreconditionFailedError();
      if (!options.ifMatch) expect(options.allowOverwrite).toBe(false);
      const etag = crypto.randomUUID();
      mock.blobs.set(path, { etag, value });
      return { etag };
    },
  };
});
const draft: MailDraft = {
  id: crypto.randomUUID(),
  from: "promotions@theresuscitationist.com",
  to: "a@example.org; b@example.org, A@example.org",
  subject: "Example",
  body: "From HQ",
  attachments: [],
  lead: "",
  updatedAt: "",
};
const origin = "https://hq.example.org";
const url = origin + "/api/mail-drafts";
function post(action: string, patch: Partial<MailDraft> = {}, source = origin) {
  return POST(
    new Request(url, {
      method: "POST",
      headers: { origin: source, "content-type": "application/json" },
      body: JSON.stringify({ action, draft: { ...draft, ...patch } }),
    }),
  );
}
describe("HQ compose", () => {
  beforeEach(() => {
    mock.owner.mockResolvedValue(true);
    mock.send.mockReset().mockResolvedValue({ data: { id: "message-id" } });
    mock.blobs.clear();
    mock.head.mockReset().mockResolvedValue({ size: 3, etag: "f" });
  });
  it("protects owner sessions and rejects other origins", async () => {
    expect((await post("send", {}, "https://foreign.example")).status).toBe(403);
    mock.owner.mockResolvedValue(false);
    expect((await GET(new Request(url))).status).toBe(401);
    expect((await post("send")).status).toBe(401);
    expect(mock.send).not.toHaveBeenCalled();
  });
  it("saves partial work privately, rejects stale updates and discards without sending", async () => {
    const result = await post("save", { to: "a@", body: "", subject: "" });
    const { draft: saved } = await result.json();
    expect(saved.updatedAt).toBeTruthy();
    const current = await GET(new Request(url));
    expect(current.headers.get("Cache-Control")).toContain("no-store");
    expect(await current.json()).toMatchObject({
      drafts: [saved],
      senders: expect.arrayContaining([draft.from, "support@genisys.aroqon.com"]),
    });
    expect((await post("save")).status).toBe(409);
    expect((await post("discard", saved)).status).toBe(200);
    expect((await post("send", saved)).status).toBe(409);
    expect(mock.send).not.toHaveBeenCalled();
  });
  it("refuses invalid mail, unsafe filenames and excessive attachments", async () => {
    for (const patch of [
      { from: "evil@example.org" },
      { to: "broken@" },
      { subject: "s\nbcc:x" },
      { attachments: ["../bad.pdf"] },
      { lead: "../outside" },
    ]) {
      expect((await post("send", patch)).status).toBe(400);
    }
    mock.head.mockResolvedValue({ size: maxAttachmentBytes + 1 });
    expect((await post("send", { attachments: ["video.mp4"] })).status).toBe(413);
    expect(mock.send).not.toHaveBeenCalled();
  });
  it("edits a reopened draft using the storage version and verifies files without sending", async () => {
    mock.blobs.set("leads/mail-" + draft.id + "/demo.mp4", { value: "abc", etag: "f" });
    const { draft: saved } = await (await post("save", { attachments: ["demo.mp4"] })).json();
    const [reopened] = (await (await GET(new Request(url))).json()).drafts;
    expect(reopened).toEqual(saved);
    const { draft: edited } = await (await post("save", { ...reopened, body: "Revised" })).json();
    expect(edited.body).toBe("Revised");
    expect(edited.id).toBe(saved.id);
    expect((await post("save", saved)).status).toBe(409);
    expect(await (await post("review", edited)).json()).toEqual({ verified: true });
    expect((await (await GET(new Request(url))).json()).drafts).toEqual([edited]);
    mock.head
      .mockResolvedValueOnce({ size: 3, etag: "f" })
      .mockResolvedValueOnce({ size: 3, etag: "changed" });
    expect((await post("review", edited)).status).toBe(409);
    expect(mock.send).not.toHaveBeenCalled();
  });
  it("checks actual file size and etag before sending a saved message", async () => {
    const { draft: saved } = await (
      await post("save", { lead: "lead-x", attachments: ["chart.pdf"] })
    ).json();
    expect(mock.head).toHaveBeenCalledWith("leads/lead-x/chart.pdf");
    expect((await post("send", saved)).status).toBe(409);
    expect(mock.send).not.toHaveBeenCalled();
  });
  it("reserves a draft once and sends private files to the intended recipients", async () => {
    mock.blobs.set("leads/mail-" + draft.id + "/demo.mp4", { value: "abc", etag: "f" });
    const { draft: saved } = await (await post("save", { attachments: ["demo.mp4"] })).json();
    const results = await Promise.all([post("send", saved), post("send", saved)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(mock.send).toHaveBeenCalledExactlyOnceWith(
      {
        from: draft.from,
        to: ["a@example.org", "b@example.org"],
        subject: draft.subject,
        text: draft.body,
        attachments: [
          { filename: "demo.mp4", contentType: "video/mp4", content: Buffer.from("abc") },
        ],
      },
      { idempotencyKey: "hq-compose-" + draft.id },
    );
    expect((await post("send")).status).toBe(409);
  });
  it("does not repeat an uncertain provider request", async () => {
    mock.send.mockRejectedValueOnce(new Error("timeout"));
    expect((await post("send")).status).toBe(502);
    expect((await post("send")).status).toBe(409);
    expect(mock.send).toHaveBeenCalledOnce();
  });
});
