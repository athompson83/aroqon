"use server";

import { isOwner } from "@/lib/auth";
import { readOutreach, writeOutreach } from "@/lib/hq";
import { reconcile, syncInput } from "@/lib/calendar-sync";
import { revalidatePath } from "next/cache";

export async function syncMeeting(input: unknown) {
  try {
    if (!(await isOwner())) return { ok: false, error: "Sign in as the HQ owner." } as const;
    const parsed = syncInput.safeParse(input);
    if (!parsed.success)
      return {
        ok: false,
        error: "Check the prospect, revision and confirmed one-off event fields.",
      } as const;
    const rows = await readOutreach();
    const plan = reconcile(rows, parsed.data, new Date(), crypto.randomUUID());
    if (plan.action === "hold") return { ok: false, error: plan.message } as const;
    if (plan.action === "same") return { ok: true, data: plan.message } as const;
    if (!("row" in plan) || (await writeOutreach([plan.row])) !== 1)
      return {
        ok: false,
        error: "Revision changed. Reload and check both calendars before continuing.",
      } as const;
    revalidatePath("/partnerships");
    revalidatePath("/partnerships/sync");
    const message =
      "key" in plan
        ? "Reserved " +
          plan.action.toUpperCase() +
          " · " +
          plan.row.company +
          " · " +
          (plan.row.google?.eventId ?? "primary") +
          " · " +
          plan.target.start +
          " to " +
          plan.target.end +
          " · HQ-" +
          plan.key +
          " · Verify in Google Calendar before completing the link."
        : plan.action === "import"
          ? "Saved the Google meeting in HQ."
          : "Linked the existing event. Google Calendar was unchanged.";
    return { ok: true, data: message } as const;
  } catch {
    return {
      ok: false,
      error: "Save unconfirmed. Recheck the reservation and Google event. Do not repeat the write.",
    } as const;
  }
}
