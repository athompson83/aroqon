import { it, expect, vi, afterEach } from "vitest";
import { notesEvent, notesRows, topics } from "../src/lib/field-notes";
import { POST } from "../src/app/api/nremt-events/route";
const mocks = vi.hoisted(() => ({
  recordNotesConversion: vi.fn(),
  addNremtStage: vi.fn(),
  addFreeStep: vi.fn(),
}));
vi.mock("../src/lib/hq", () => mocks);
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});
const digest = "a".repeat(64);
it("uses the exact nine campaign names and rejects spoofed outcomes", () => {
  for (const topic of topics) {
    expect(notesEvent.safeParse({ stage: "account", topic, match: null }).success).toBe(true);
    expect(notesEvent.safeParse({ stage: "checkout", topic, match: digest }).success).toBe(true);
  }
  for (const [stage, topic, match] of [
    ["account", "oops", null],
    ["checkout", "shock", null],
    ["monthly", "acs", digest],
    ["account", "capno", digest],
    ["checkout", "stroke", "cs_live_value"],
  ]) {
    expect(notesEvent.safeParse({ stage, topic, match }).success).toBe(false);
  }
});
it("shows missing readings separately from verified zero and does not sum returns", () => {
  const data = notesRows(
    ["Registrations lifetime", "Paid lifetime", "Monthly lifetime", "Paid daily"].map(
      (label, i) => ({ label, source: "Field Notes · STROKE", day: "2027-01-25", value: i }),
    ),
  );
  expect(data).toHaveLength(9);
  expect(data[2]).toMatchObject({ day: "01-20", accounts: 0, paid: 1 });
  expect(data[0].paid).toBeUndefined();
});
it("authenticates and records primary events first, isolating campaign failure", async () => {
  const token = "t".repeat(48);
  vi.stubEnv("NREMT_EVENT_KEY", token);
  const send = (key: string, topic = "shock") => {
    const body = JSON.stringify({ stage: "account", receipt: digest, path: "other" });
    return POST(
      new Request("https://hq.aroqon.com/api/nremt-events", {
        method: "POST",
        body,
        headers: {
          authorization: "Bearer " + key,
          "content-length": String(body.length),
          "content-type": "application/json",
          "x-nremt-notes": topic,
        },
      }),
    );
  };
  expect((await send("bad")).status).toBe(403);
  mocks.addNremtStage.mockResolvedValueOnce(false).mockResolvedValue(true);
  expect((await send(token)).status).toBe(503);
  expect((await send(token, "bad")).status).toBe(204);
  expect(mocks.recordNotesConversion).not.toHaveBeenCalled();
  mocks.recordNotesConversion.mockRejectedValueOnce(new Error());
  expect((await send(token)).status).toBe(204);
  expect(mocks.recordNotesConversion).toHaveBeenCalledWith("account", digest, "shock", null);
});
