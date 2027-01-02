"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { linkMailTask } from "./mail-task";
import { isOwner } from "./auth";
import { env } from "./env";
import { saveTask, saveTriage, setSignalStatus } from "./hq";
import { TaskInput, type Task } from "./hq-types";
import { replyHeaders } from "./compose-backend";
import { fetchBody, sendReply, sendSignInLink, type MailBody } from "./resend";
import { newNonce, SESSION_COOKIE, signToken, SIGNIN_TTL_MS } from "./session";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

function fail(e: unknown): { ok: false; error: string } {
  return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
}

const NOT_SIGNED_IN = { ok: false, error: "Not signed in" } as const;

export async function saveTaskAction(input: unknown): Promise<Result<Task>> {
  if (!(await isOwner())) return NOT_SIGNED_IN;
  const parsed = TaskInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That task is not valid" };
  if (!parsed.data.id && !parsed.data.title) return { ok: false, error: "A task needs a title" };
  try {
    const task = await saveTask(parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, data: task };
  } catch (e) {
    return fail(e);
  }
}

const SignalInput = z.object({
  id: z.uuid(),
  status: z.enum(["open", "resolved", "muted"]),
});

export async function signalAction(input: unknown): Promise<Result<null>> {
  if (!(await isOwner())) return NOT_SIGNED_IN;
  const parsed = SignalInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change is not valid" };
  try {
    await setSignalStatus(parsed.data.id, parsed.data.status);
    revalidatePath("/", "layout");
    return { ok: true, data: null };
  } catch (e) {
    return fail(e);
  }
}

export async function dropTasksAction(input: unknown): Promise<Result<number>> {
  if (!(await isOwner())) return NOT_SIGNED_IN;
  const parsed = z.object({ ids: z.array(z.uuid()).min(1).max(100) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Nothing to drop" };
  try {
    for (const id of parsed.data.ids) await saveTask({ id, status: "dropped" });
    revalidatePath("/", "layout");
    return { ok: true, data: parsed.data.ids.length };
  } catch (e) {
    return fail(e);
  }
}

const TriageInput = z.object({
  email_id: z.string().min(1).max(100),
  direction: z.enum(["received", "sent"]),
  category: z.string().min(1).max(40).optional(),
  priority: z.enum(["urgent", "normal", "low"]).optional(),
  handled: z.boolean().optional(),
});

export async function triageAction(input: unknown): Promise<Result<null>> {
  if (!(await isOwner())) return NOT_SIGNED_IN;
  const parsed = TriageInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change is not valid" };
  try {
    // A first triage row needs a category; callers pass the one on screen.
    await saveTriage({ category: "Other", ...parsed.data });
    revalidatePath("/mail");
    return { ok: true, data: null };
  } catch (e) {
    return fail(e);
  }
}

export async function mailBodyAction(input: unknown): Promise<Result<MailBody>> {
  if (!(await isOwner())) return NOT_SIGNED_IN;
  const parsed = z
    .object({ id: z.uuid(), direction: z.enum(["received", "sent"]) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown email" };
  try {
    return { ok: true, data: await fetchBody(parsed.data.id, parsed.data.direction) };
  } catch (e) {
    return fail(e);
  }
}

const ReplyInput = z.strictObject({
  id: z.uuid(),
  requestId: z.uuid(),
  from: z.email(),
  to: z.email(),
  subject: z
    .string()
    .max(500)
    .regex(/^[^\r\n\u2028\u2029]*$/),
  text: z.string().trim().min(1).max(20_000),
});

export async function replyAction(input: unknown): Promise<Result<string>> {
  if (!(await isOwner())) return NOT_SIGNED_IN;
  const parsed = ReplyInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "The reply needs a message" };
  try {
    const { id, ...reply } = parsed.data;
    const headers = await replyHeaders(id, reply.from, reply.to);
    const sent = await sendReply({ ...reply, headers });
    revalidatePath("/mail");
    return { ok: true, data: sent };
  } catch (e) {
    return fail(e);
  }
}

export async function requestSignInAction(input: unknown): Promise<Result<null>> {
  const parsed = z.object({ email: z.email() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter an email address" };
  // Same answer whether or not the address is the owner's, so the form does
  // not confirm who owns HQ.
  try {
    const e = env();
    if (parsed.data.email.toLowerCase() === e.HQ_OWNER_EMAIL.toLowerCase()) {
      const token = await signToken(
        {
          purpose: "signin",
          sub: e.HQ_OWNER_EMAIL.toLowerCase(),
          exp: Date.now() + SIGNIN_TTL_MS,
          nonce: newNonce(),
        },
        e.HQ_SESSION_SECRET,
      );
      const url = new URL("/auth/callback", e.HQ_BASE_URL);
      url.searchParams.set("token", token);
      await sendSignInLink(e.HQ_OWNER_EMAIL, url.toString());
    }
  } catch (err) {
    return fail(err);
  }
  return { ok: true, data: null };
}

export async function signOutAction(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

import { affiliateData } from "./hq";
import { snapshot } from "./affiliates";
export async function saveAffiliates(input: unknown): Promise<Result<number>> {
  try {
    if (!(await isOwner())) return NOT_SIGNED_IN;
    const value = snapshot.safeParse(input);
    if (!value.success || !value.data.payload)
      return {
        ok: false,
        error: "Check the catalog and monthly values for missing fields or duplicates.",
      };
    const saved = await affiliateData({
      revision: value.data.revision,
      payload: value.data.payload,
    });
    revalidatePath("/affiliates");
    return { ok: true, data: saved.revision };
  } catch {
    return { ok: false, error: "Save failed. Reload to check for newer changes before retrying." };
  }
}

import { loadDashboard, ingest } from "./hq";
import { reviewSchema, windows, asReport } from "./youtube";
export async function recordYouTube(input: unknown): Promise<Result<string>> {
  try {
    if (!(await isOwner())) return NOT_SIGNED_IN;
    const v = reviewSchema.safeParse(input);
    if (!v.success) return { ok: false, error: "Check the end date, numbers and review notes." };
    const r = v.data;
    const past = windows((await loadDashboard()).metrics);
    if (past.some((w) => w.end === r.end))
      return { ok: false, error: "This period already exists. Refresh to see it." };
    const payload = asReport(r);
    const receipt = z
      .object({ metrics: z.number().int(), reports: z.number().int() })
      .safeParse(await ingest(payload));
    if (
      !receipt.success ||
      receipt.data.reports !== 1 ||
      receipt.data.metrics !== payload.metrics.length
    )
      return { ok: false, error: "Incomplete confirmation. Refresh before retrying." };
    revalidatePath("/", "layout");
    return { ok: true, data: r.end };
  } catch {
    return { ok: false, error: "Save could not be confirmed. Refresh before retrying." };
  }
}

export async function mailTaskAction(input: unknown): ReturnType<typeof linkMailTask> {
  if (!(await isOwner())) return NOT_SIGNED_IN;
  return linkMailTask(input, saveTaskAction);
}

export async function saveAppReading(text: string): Promise<Result<number>> {
  try {
    if (!(await isOwner())) return NOT_SIGNED_IN;
    if (typeof text !== "string" || text.length > 300000)
      return { ok: false, error: "Import up to 300,000 characters at a time." };
    let input: unknown;
    try {
      input = JSON.parse(text);
    } catch {
      return { ok: false, error: "Enter valid JSON. No readings have been changed." };
    }
    const { importApps } = await import("./app-storage");
    const result = await importApps(input);
    if (result.ok) revalidatePath("/apps");
    return result;
  } catch {
    return {
      ok: false,
      error: "Save unconfirmed. Refresh to check for newer readings before retrying.",
    };
  }
}

import { checkedSite, runTracking } from "./tracking-checks";
export async function checkDeliveryAction(
  input: unknown,
): Promise<Result<{ label: string; ok: boolean }[]>> {
  if (!(await isOwner())) return NOT_SIGNED_IN;
  const site = checkedSite.safeParse(input);
  if (!site.success) return { ok: false, error: "Unknown site" };
  try {
    return { ok: true, data: await runTracking(site.data) };
  } catch {
    return { ok: false, error: "Delivery check unavailable" };
  }
}
