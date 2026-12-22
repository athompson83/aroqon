import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/mail-history/route";

const mocks = vi.hoisted(() => ({
  owner: vi.fn(),
  dashboard: vi.fn(),
  sent: { get: vi.fn(), list: vi.fn() },
  received: { get: vi.fn(), list: vi.fn() },
}));
vi.mock("@/lib/auth", () => ({ isOwner: mocks.owner }));
vi.mock("@/lib/env", () => ({ env: () => ({ RESEND_API_KEY: "test" }) }));
vi.mock("@/lib/hq", () => ({ loadDashboard: mocks.dashboard }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { ...mocks.sent, receiving: mocks.received };
  },
}));
const id = "01964149-0871-7e58-9a19-e28bfc53eb58",
  after = "ae4bbdd5-40c8-427a-b24e-e27c239902ec";
const second = "ef4bbdd5-40c8-427a-b24e-e27c239902ec";
const read = (query: string, headers: Record<string, string> = {}) =>
  GET(new Request("https://hq.example.com/api/mail-history?" + query, { headers }));
const mail = {
  id,
  from: "Customer <customer@example.org>",
  to: ["info@riseswfl.com"],
  subject: "Subscription",
  created_at: "2026-09-14T12:00:00Z",
  html: "secret",
  text: "secret",
  raw: { download_url: "secret" },
  headers: { example: "secret" },
  attachments: [{ filename: "secret" }],
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.owner.mockResolvedValue(true);
  mocks.dashboard.mockResolvedValue({
    triage: [{ email_id: id, category: "Other", priority: "normal", handled: true }],
  });
});
it("checks access and requires exactly one valid cursor or message ID", async () => {
  const valid = "direction=sent&after=" + after;
  mocks.owner.mockResolvedValueOnce(false);
  expect((await read(valid)).status).toBe(401);
  expect((await read(valid, { origin: "https://another.example.com" })).status).toBe(403);
  for (const invalid of [
    "direction=received",
    "direction=wrong&id=" + id,
    valid + "&id=" + id,
    valid + "&after=" + after,
    "direction=sent&after=bad",
    "id=" + id,
  ]) {
    expect((await read(invalid)).status).toBe(400);
  }
  expect(mocks.dashboard).not.toHaveBeenCalled();
  expect(mocks.sent.list).not.toHaveBeenCalled();
  expect(mocks.received.get).not.toHaveBeenCalled();
});
it.each(["sent", "received"] as const)(
  "pages %s mail in provider order with triage",
  async (direction) => {
    mocks[direction].list.mockResolvedValue({
      data: {
        data: [mail, { ...mail, id: second, created_at: "2026-09-15T12:00:00Z" }],
        has_more: true,
      },
    });
    const r = await read("direction=" + direction + "&after=" + after);
    expect(mocks[direction].list).toHaveBeenCalledWith({ after, limit: 100 });
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const result = await r.json();
    expect(result).toMatchObject({
      mails: [
        { id, direction, category: "Other", handled: true },
        { id: second, direction, handled: false },
      ],
      more: true,
    });
    expect(JSON.stringify(result)).not.toContain("secret");
  },
);
it.each(["sent", "received"] as const)(
  "looks up a single old %s message without exposing its contents",
  async (direction) => {
    mocks[direction].get.mockResolvedValue({
      data: { ...mail, ...(direction === "sent" ? { last_event: "delivered" } : {}) },
    });
    const r = await read("direction=" + direction + "&id=" + id);
    expect(mocks[direction].get.mock.calls[0][0]).toBe(id);
    const result = await r.json();
    expect(result).toMatchObject({
      mails: [{ id, direction, deliveryStatus: direction === "sent" ? "delivered" : null }],
      more: false,
    });
    expect(JSON.stringify(result)).not.toContain("secret");
  },
);
it("does not leak provider errors, accept mismatched IDs or loop over an empty page", async () => {
  mocks.sent.get
    .mockResolvedValueOnce({ error: { statusCode: 404, message: "secret" } })
    .mockResolvedValueOnce({ data: { ...mail, id: second } });
  const r = await read("direction=sent&id=" + id);
  expect(r.status).toBe(404);
  expect(await r.text()).toBe("");
  expect((await read("direction=sent&id=" + id)).status).toBe(502);
  mocks.received.list.mockResolvedValue({ data: { data: [], has_more: true } });
  expect((await read("direction=received&after=" + after)).status).toBe(502);
});
