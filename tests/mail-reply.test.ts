import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { editDraft, replyHeaders } from "@/lib/compose-backend";
import { composeRequest, type MailDraft } from "@/lib/compose-schema";

const mock = vi.hoisted(() => ({
  receive: vi.fn(),
  send: vi.fn(),
  blobs: new Map<string, { etag: string; value: string }>(),
}));
vi.mock("@/lib/env", () => ({ env: () => ({ RESEND_API_KEY: "test" }) }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { receiving: { get: mock.receive }, send: mock.send };
  },
}));
vi.mock("@vercel/blob", () => ({
  head: async (path: string) => mock.blobs.get(path),
  get: async (path: string) => {
    const row = mock.blobs.get(path);
    return row ? { stream: new Response(row.value).body } : null;
  },
  put: async (path: string, value: string, options: { access: string; ifMatch?: string }) => {
    expect(options.access).toBe("private");
    expect(options.ifMatch).toBe(mock.blobs.get(path)?.etag);
    const etag = crypto.randomUUID();
    mock.blobs.set(path, { etag, value });
    return { etag };
  },
  BlobNotFoundError: class extends Error {},
  BlobPreconditionFailedError: class extends Error {},
}));

const original = {
  id: crypto.randomUUID(),
  from: "Customer <customer@example.org>",
  reply_to: ["Help desk <Reply@Example.org>"],
  to: ["info@certivo.tools"],
  received_for: ["Adam <ADAM@riseswfl.com>"],
  message_id: "original@example.org",
};
const draft: MailDraft = {
  id: crypto.randomUUID(),
  replyId: original.id,
  from: "adam@riseswfl.com",
  to: "reply@example.org",
  subject: "Re: Question",
  body: "Thanks for reaching out.",
  lead: "",
  attachments: [],
  updatedAt: "",
};
const headers = { "In-Reply-To": "<original@example.org>", References: "<original@example.org>" };

beforeEach(() => {
  vi.stubEnv("HQ_MAIL_SENDERS", "");
  mock.blobs.clear();
  mock.receive.mockReset().mockResolvedValue({ data: original });
  mock.send.mockReset().mockResolvedValue({ data: { id: "sent" } });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("verified reply headers", () => {
  it("uses the receiving envelope and Reply-To and allows an alternate sender on the same project", async () => {
    expect(await replyHeaders(original.id, "hello@riseswfl.com", " REPLY@example.org ")).toEqual(
      headers,
    );
    expect(mock.receive).toHaveBeenCalledExactlyOnceWith(original.id, { html_format: "cid" });
  });
  it("falls back to To and From and does not double-wrap an existing reference", async () => {
    mock.receive.mockResolvedValueOnce({
      data: { ...original, received_for: [], reply_to: [], message_id: "<original@example.org>" },
    });
    expect(await replyHeaders(original.id, "info@certivo.tools", "customer@example.org")).toEqual(
      headers,
    );
  });
  it("omits headers for a missing Message-ID but still checks the sender", async () => {
    mock.receive.mockResolvedValue({ data: { ...original, message_id: null } });
    expect(await replyHeaders(original.id, draft.from, draft.to)).toBeUndefined();
    await expect(replyHeaders(original.id, "info@certivo.tools", draft.to)).rejects.toMatchObject({
      status: 400,
    });
  });
  it("refuses missing or mismatched original messages", async () => {
    for (const result of [
      { error: { message: "not available" } },
      { data: null },
      { data: { ...original, id: crypto.randomUUID() } },
    ]) {
      mock.receive.mockResolvedValueOnce(result);
      await expect(replyHeaders(original.id, draft.from, draft.to)).rejects.toMatchObject({
        status: 502,
      });
    }
  });
  it("rejects malformed message references", async () => {
    for (const message_id of [
      "<unclosed",
      "double id",
      "a\r\nBcc: other@example.org",
      "a\u0000b",
      "x".repeat(501),
    ]) {
      mock.receive.mockResolvedValueOnce({ data: { ...original, message_id } });
      await expect(replyHeaders(original.id, draft.from, draft.to)).rejects.toThrow(
        "Invalid message reference",
      );
    }
  });
});

describe("threaded drafts", () => {
  it("rejects invalid thread IDs and client-supplied raw headers", () => {
    for (const patch of [{ replyId: "invalid" }, { headers }]) {
      expect(
        composeRequest.safeParse({ action: "send", draft: { ...draft, ...patch } }).success,
      ).toBe(false);
    }
  });

  it.each([
    { from: "info@certivo.tools" },
    { from: "forwarding@riseswfl.com" },
    { to: "customer@example.org" },
    { to: "reply@example.org, other@example.org" },
  ])(
    "rejects a changed sender or destination before review or reservation for %o",
    async (patch) => {
      for (const action of ["review", "send"] as const) {
        await expect(editDraft({ action, draft: { ...draft, ...patch } })).rejects.toMatchObject({
          status: 400,
        });
      }
      expect(mock.blobs.size).toBe(0);
      expect(mock.send).not.toHaveBeenCalled();
    },
  );

  it("requires a fresh draft to add, drop or switch the reply thread", async () => {
    const { draft: saved } = await editDraft({ action: "save", draft });
    expect(saved?.replyId).toBe(original.id);
    for (const replyId of [undefined, crypto.randomUUID()]) {
      await expect(
        editDraft({ action: "send", draft: { ...saved!, replyId } }),
      ).rejects.toMatchObject({ status: 409 });
    }
    const fresh = { ...draft, id: crypto.randomUUID(), replyId: undefined };
    const { draft: standalone } = await editDraft({ action: "save", draft: fresh });
    await expect(
      editDraft({ action: "save", draft: { ...standalone!, replyId: original.id } }),
    ).rejects.toMatchObject({ status: 409 });
    expect(mock.receive).not.toHaveBeenCalled();
    expect(mock.send).not.toHaveBeenCalled();
  });

  it("rechecks the envelope on send and uses only the latest saved version once", async () => {
    const { draft: saved } = await editDraft({ action: "save", draft });
    const { draft: edited } = await editDraft({
      action: "save",
      draft: { ...saved!, body: "Revised answer" },
    });
    expect(edited?.updatedAt).not.toBe(saved?.updatedAt);
    await expect(editDraft({ action: "send", draft: saved! })).rejects.toMatchObject({
      status: 409,
    });
    await expect(editDraft({ action: "review", draft: edited! })).resolves.toEqual({
      verified: true,
    });
    expect(mock.send).not.toHaveBeenCalled();
    mock.receive.mockResolvedValueOnce({
      data: { ...original, reply_to: ["different@example.org"] },
    });
    await expect(editDraft({ action: "send", draft: edited! })).rejects.toMatchObject({
      status: 400,
    });
    expect(mock.send).not.toHaveBeenCalled();
    await expect(editDraft({ action: "send", draft: edited! })).resolves.toEqual({ sent: true });
    await expect(editDraft({ action: "send", draft: edited! })).rejects.toMatchObject({
      status: 409,
    });
    expect(mock.send).toHaveBeenCalledExactlyOnceWith(
      { from: draft.from, to: [draft.to], subject: draft.subject, text: "Revised answer", headers },
      { idempotencyKey: "hq-compose-" + draft.id },
    );
  });
});
