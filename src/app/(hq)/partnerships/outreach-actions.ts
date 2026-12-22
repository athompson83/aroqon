"use server";

import { isOwner } from "@/lib/auth";
import { readOutreach, writeOutreach } from "@/lib/hq";
import {
  bulkEdit,
  edit,
  editableStage,
  finished,
  seed,
  transition,
  type Prospect,
} from "@/lib/outreach";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { wakeCalendar } from "@/lib/calendar-bridge";

function notifyCalendar() {
  // The saved meeting remains queued if the deployment or the trigger is down.
  try {
    after(async () => {
      await wakeCalendar();
    });
  } catch {
    // A missing Next request context cannot roll back the committed edit.
  }
}

export async function outreachAction(input: unknown) {
  const invalid = {
    ok: false,
    error: "Check the stage, dates and message history. Refresh before retrying.",
  } as const;
  const duplicate = {
    ok: false,
    error: "Another prospect already uses this email. Check the address before saving.",
  } as const;
  try {
    if (!(await isOwner())) return { ok: false, error: "Sign in as the HQ owner." } as const;
    let count = 0;
    if (Array.isArray(input)) {
      const v = seed.safeParse(input);
      if (!v.success) return invalid;
      count = await writeOutreach(v.data);
      if (count && v.data.some((r) => r.email || r.meeting)) notifyCalendar();
    } else {
      const v = edit.safeParse(input);
      if (!v.success) {
        if (v.error.issues.some((issue) => issue.path[0] === "email"))
          return { ok: false, error: "Enter one valid contact email or leave it blank." } as const;
        return invalid;
      }
      const rows = await readOutreach();
      const row = rows.find((p) => p.id === v.data.id);
      if (!row) return invalid;
      const update = transition(row, v.data);
      if (!update) return invalid;
      if (
        update.email !== row.email &&
        rows.some((p) => p.email.toLowerCase() === update.email.toLowerCase())
      )
        return duplicate;
      count = await writeOutreach([update]);
      if (!count)
        return {
          ok: false,
          error: "Record already changed. Refresh and check the conversation before acting.",
        } as const;
      if (
        update.email !== row.email ||
        (update.meeting &&
          (update.meeting.date !== row.meeting?.date ||
            update.meeting.start !== row.meeting?.start ||
            update.meeting.end !== row.meeting?.end ||
            update.stage !== row.stage))
      )
        notifyCalendar();
    }
    revalidatePath("/partnerships");
    return { ok: true, data: count } as const;
  } catch (error) {
    // The unique index also protects concurrent saves on different prospects.
    if (error instanceof Error && error.message.includes("partner_outreach_email"))
      return duplicate;
    return {
      ok: false,
      error: "Update unconfirmed. Refresh and check the record before retrying.",
    } as const;
  }
}

export async function bulkOutreachAction(input: unknown) {
  try {
    if (!(await isOwner())) return { ok: false, error: "Sign in as the HQ owner." } as const;
    const parsed = bulkEdit.safeParse(input);
    if (!parsed.success)
      return { ok: false, error: "Check the selection, stage, reminder and next step." } as const;

    const { rows, changes } = parsed.data;
    const current = new Map((await readOutreach()).map((row) => [row.id, row]));
    const skipped: string[] = [];
    const unconfirmed: string[] = [];
    const updates: Prospect[] = [];
    let saved = 0;
    let unchanged = 0;
    for (const ref of rows) {
      const row = current.get(ref.id);
      if (
        !row ||
        !editableStage(row.stage) ||
        (changes.review && finished(changes.stage ?? row.stage))
      ) {
        skipped.push(ref.id);
        continue;
      }
      const update = transition(row, {
        ...ref,
        mode: "edit",
        stage: changes.stage ?? row.stage,
        review: changes.review,
        nextStep: changes.nextStep,
        note: row.note,
        due: row.due,
      });
      if (!update) skipped.push(ref.id);
      else if (
        row.stage === update.stage &&
        row.due === update.due &&
        (row.review ?? null) === (update.review ?? null) &&
        (row.nextStep ?? "") === (update.nextStep ?? "")
      )
        unchanged++;
      else updates.push(update);
    }

    // The database accepts multiple inserts, but each revision-checked update must be a singleton.
    const concurrency = 6;
    for (let i = 0; i < updates.length; i += concurrency) {
      const batch = updates.slice(i, i + concurrency);
      const results = await Promise.allSettled(batch.map(async (row) => writeOutreach([row])));
      results.forEach((result, index) => {
        if (result.status === "rejected") unconfirmed.push(batch[index].id);
        else if (result.value === 0) skipped.push(batch[index].id);
        else saved++;
      });
    }
    revalidatePath("/partnerships");
    return { ok: true, data: { saved, unchanged, skipped, unconfirmed } } as const;
  } catch {
    return {
      ok: false,
      error: "Update unconfirmed. Refresh and review the selection before retrying.",
    } as const;
  }
}
