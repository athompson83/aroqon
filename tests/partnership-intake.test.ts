import { expect, it, vi } from "vitest";
import { intakePartnership } from "../src/lib/partnership-intake";
import { partnershipUpdate } from "../src/lib/partnerships";

const sample = {
  submissionId: "b29d1731-fbfd-4a22-b3b6-f1fd4fe5fa2d",
  source: "the-resuscitationist",
  name: "Test Person",
  company: "Example Training",
  email: "contact@example.com",
  message: "Synthetic inquiry. Not a real lead.",
};
const token = "a".repeat(32);
function request(body: unknown, authorization = `Bearer ${token}`) {
  return new Request("https://hq.example.com/api/partnership-inquiries", {
    method: "POST",
    headers: { authorization, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

it("fails closed if disabled or called without the exact dedicated bearer", async () => {
  const accept = vi.fn().mockResolvedValue("created");
  expect((await intakePartnership(request(sample), undefined, accept)).status).toBe(503);
  expect((await intakePartnership(request(sample, token), token, accept)).status).toBe(401);
  expect(
    (await intakePartnership(request(sample, "Bearer " + "b".repeat(32)), token, accept)).status,
  ).toBe(401);
  expect(accept).not.toHaveBeenCalled();
});

it("accepts a verified gateway request with non-cacheable, data-free results", async () => {
  const accept = vi
    .fn()
    .mockResolvedValueOnce("created")
    .mockResolvedValueOnce("duplicate")
    .mockResolvedValueOnce("conflict");
  const first = await intakePartnership(
    request({ ...sample, email: " CONTACT@example.com " }),
    token,
    accept,
  );
  expect(first.status).toBe(201);
  expect(first.headers.get("cache-control")).toBe("no-store");
  expect(await first.json()).toEqual({ ok: true, duplicate: false });
  expect(accept).toHaveBeenLastCalledWith(sample);
  const repeated = await intakePartnership(request(sample), token, accept);
  expect(repeated.status).toBe(200);
  expect(await repeated.json()).toEqual({ ok: true, duplicate: true });
  const conflict = await intakePartnership(
    request({ ...sample, message: "Changed body" }),
    token,
    accept,
  );
  expect(conflict.status).toBe(409);
  expect(await conflict.json()).toEqual({ error: "Submission conflict" });
});

it("rejects unknown fields, oversize payload, invalid email and unsafe source", async () => {
  const accept = vi.fn().mockResolvedValue("created");
  for (const invalid of [
    { ...sample, status: "booked" },
    { ...sample, source: "https://example.com" },
    { ...sample, email: "not an email" },
    { ...sample, name: "First\nSecond" },
    { ...sample, message: "x".repeat(4001) },
  ]) {
    expect((await intakePartnership(request(invalid), token, accept)).status).toBe(422);
  }
  expect(
    (await intakePartnership(request({ ...sample, message: "x".repeat(25000) }), token, accept))
      .status,
  ).toBe(413);
  expect(accept).not.toHaveBeenCalled();
});

it("does not reflect provider errors to submitters", async () => {
  const accept = vi.fn().mockRejectedValue(new Error("private-record@example.com"));
  const response = await intakePartnership(request(sample), token, accept);
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "Intake unavailable" });
});

it("only validates private status and notes edits, with an expected record timestamp", () => {
  const update = {
    id: sample.submissionId,
    updatedAt: "2026-12-20T16:00:00+00:00",
    status: "booked",
    notes: "Example notes.",
  };
  expect(partnershipUpdate.safeParse(update).success).toBe(true);
  expect(partnershipUpdate.safeParse({ ...update, status: "pending" }).success).toBe(false);
  expect(partnershipUpdate.safeParse({ ...update, updatedAt: "" }).success).toBe(false);
  expect(partnershipUpdate.safeParse({ ...update, email: "illicit@edit.example" }).success).toBe(
    false,
  );
});
