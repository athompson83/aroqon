import { timingSafeEqual } from "node:crypto";
import {
  partnershipSubmission,
  type PartnershipSubmission,
  type partnershipIngestResult,
} from "./partnerships";
import type { z } from "zod";

const MAX_BYTES = 24_000;

function reply(status: number, body: { ok: true; duplicate: boolean } | { error: string }) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function intakePartnership(
  request: Request,
  token: string | undefined,
  accept: (input: PartnershipSubmission) => Promise<z.infer<typeof partnershipIngestResult>>,
): Promise<Response> {
  if (!token || token.length < 32) return reply(503, { error: "Intake unavailable" });
  const bearer = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const presented = Buffer.from(bearer ?? "");
  const expected = Buffer.from(token);
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    return reply(401, { error: "Unauthorized" });
  }
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
  ) {
    return reply(415, { error: "Expected JSON" });
  }
  if (Number(request.headers.get("content-length")) > MAX_BYTES) {
    return reply(413, { error: "Payload too large" });
  }
  const reader = request.body?.getReader();
  if (!reader) return reply(400, { error: "Missing JSON" });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let raw = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        return reply(413, { error: "Payload too large" });
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } catch {
    return reply(400, { error: "Invalid JSON" });
  } finally {
    reader.releaseLock();
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return reply(400, { error: "Invalid JSON" });
  }
  const parsed = partnershipSubmission.safeParse(data);
  if (!parsed.success) return reply(422, { error: "Invalid inquiry" });

  try {
    const result = await accept(parsed.data);
    if (result === "created") return reply(201, { ok: true, duplicate: false });
    if (result === "duplicate") return reply(200, { ok: true, duplicate: true });
    return reply(409, { error: "Submission conflict" });
  } catch {
    // Do not disclose or log database errors, payloads, credentials or contact details.
    return reply(503, { error: "Intake unavailable" });
  }
}
