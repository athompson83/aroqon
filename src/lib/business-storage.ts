import "server-only";
import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from "@vercel/blob";
import { blankBusiness, businessRecord, easternDate, savedBusiness } from "./business";
import { z } from "zod";

const path = "business-operations/company-v1.json";
const saveInput = z.strictObject({
  revision: z.string().min(1).max(250).nullable(),
  record: businessRecord,
});

export async function readBusiness() {
  // Get a strong revision before reading. If another save intervenes, an edit using
  // the earlier revision fails rather than overwriting that newer record.
  let revision: string;
  try {
    revision = (await head(path)).etag;
    if (!revision || revision.startsWith("W/")) throw new Error("Missing revision");
  } catch (error) {
    if (error instanceof BlobNotFoundError)
      return { record: blankBusiness(), updatedAt: null, revision: null };
    throw error;
  }
  const file = await get(path, { access: "private", useCache: false });
  if (!file || file.statusCode !== 200 || !file.stream)
    throw new Error("Business records unavailable");
  const state = savedBusiness.parse(await new Response(file.stream).json());
  const after = (await head(path)).etag;
  if (after !== revision) throw new Error("Business records changed; refresh");
  return { ...state, revision };
}

const fail = (error: string) => ({ ok: false as const, error });

export async function writeBusiness(input: unknown) {
  const parsed = saveInput.safeParse(input);
  if (!parsed.success) return fail("Check the company record, dates, filing number and checklist.");
  const now = easternDate(Date.now());
  if (
    parsed.data.record.verifiedOn > now ||
    (parsed.data.record.lastAnnualReportYear !== null &&
      parsed.data.record.lastAnnualReportYear > Number(now.slice(0, 4)))
  )
    return fail("Only record confirmations and annual reports already received or filed.");
  const current = await readBusiness();
  if (current.revision !== parsed.data.revision)
    return fail("The record changed elsewhere. Refresh before saving.");
  // No write for a no-op, including the same owner double-click.
  if (JSON.stringify(current.record) === JSON.stringify(parsed.data.record) && current.revision)
    return { ok: true as const, data: current };
  const content = { record: parsed.data.record, updatedAt: new Date().toISOString() };
  try {
    await put(path, JSON.stringify(content), {
      access: "private",
      addRandomSuffix: false,
      contentType: "application/json",
      allowOverwrite: !!current.revision,
      ...(current.revision ? { ifMatch: current.revision } : {}),
    });
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError)
      return fail("Another save won. Refresh before trying again.");
    // Do not blindly retry a write whose outcome may be uncertain.
    return fail("Save not confirmed. Refresh and inspect the record before retrying.");
  }
  const verified = await readBusiness();
  if (
    JSON.stringify(verified.record) !== JSON.stringify(content.record) ||
    verified.updatedAt !== content.updatedAt
  )
    return fail("Save read-back differs. Refresh before trying again.");
  return { ok: true as const, data: verified };
}
