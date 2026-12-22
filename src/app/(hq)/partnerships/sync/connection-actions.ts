"use server";
import { revalidatePath } from "next/cache";
import { isOwner } from "@/lib/auth";
import { calendarConnection } from "@/lib/hq";
import { bridgeKey, endpointId, wakeCalendar } from "@/lib/calendar-bridge";

const failed = { ok: false, error: "Check the owner session and calendar connection." } as const;

export async function pairCalendar() {
  try {
    if (!(await isOwner())) return failed;
    const connection = await calendarConnection("pair");
    if (!connection) return failed;
    return { ok: true, data: bridgeKey(connection.pairing) } as const;
  } catch {
    return failed;
  }
}

export async function saveEndpoint(url: unknown) {
  try {
    if (!(await isOwner())) return failed;
    const deployment = typeof url === "string" && endpointId(url);
    if (!deployment)
      return {
        ok: false,
        error: "Enter a Google Apps Script web app URL ending in /exec.",
      } as const;
    const c = await calendarConnection();
    if (!c) return failed;
    if (!(await wakeCalendar(deployment)))
      return {
        ok: false,
        error: "Google did not confirm a live sync. Verify authorization and the deployment URL.",
      } as const;
    const saved = await calendarConnection("endpoint", { pairing: c.pairing, deployment });
    if (saved?.deployment !== deployment) return failed;
    revalidatePath("/partnerships/sync");
    return { ok: true, data: "Google confirmed the live connection." } as const;
  } catch {
    return failed;
  }
}

export async function disconnectCalendar() {
  try {
    if (!(await isOwner())) return failed;
    const c = await calendarConnection();
    if (c && (await calendarConnection("disconnect", { pairing: c.pairing }))) return failed;
    revalidatePath("/partnerships/sync");
    return { ok: true, data: "Disconnected. The previous key is invalid." } as const;
  } catch {
    return failed;
  }
}
