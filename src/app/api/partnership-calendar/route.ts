import { randomUUID } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { env } from "@/lib/env";
import { calendarConnection, consumeNonce, readOutreach, writeOutreach } from "@/lib/hq";
import { authenticated, bridgeKey, signedMessage } from "@/lib/calendar-bridge";
import { reconcile, syncInput } from "@/lib/calendar-sync";
import { finished } from "@/lib/outreach";
import { googleSlot } from "@/lib/meeting-time";

export const dynamic = "force-dynamic";
const account = z.email().max(254);
const command = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("directory"), account }),
  syncInput.extend({ op: z.literal("compare"), account }),
  z.strictObject({
    op: z.literal("complete"),
    wake: z.uuid().optional(),
    account,
    held: z.array(syncInput.shape.lead).max(2000),
  }),
]);

function result(data: object, status = 200) {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
  });
}
const reject = (status: number) => result({ action: "hold" }, status);

export async function POST(req: Request) {
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    Number(req.headers.get("content-length")) > 150000
  )
    return reject(400);
  try {
    const envelope = signedMessage.safeParse(await req.json().catch(() => null));
    if (!envelope.success) return reject(400);
    const message = envelope.data;
    const connection = await calendarConnection();
    if (!connection || !authenticated(message, bridgeKey(connection.pairing))) return reject(401);
    let raw: unknown;
    try {
      raw = JSON.parse(message.body);
    } catch {
      return reject(400);
    }
    const parsed = command.safeParse(raw);
    if (!parsed.success) return reject(400);
    const data = parsed.data;
    if (data.account.toLowerCase() !== env().HQ_OWNER_EMAIL.toLowerCase()) return reject(403);
    if (!(await consumeNonce("calendar:" + message.nonce))) return reject(409);

    if (data.op === "complete") {
      const saved = await calendarConnection("complete", {
        pairing: connection.pairing,
        held: [...new Set(data.held)],
        wake: data.wake,
      });
      if (saved?.pairing !== connection.pairing) return reject(409);
      return result({ ok: true });
    }
    const rows = await readOutreach();
    if (data.op === "directory") {
      return result({
        leads: rows.map((r) => {
          const active =
            !finished(r.stage) &&
            !["sending", "paused"].includes(r.stage) &&
            !(r.google && !r.meeting);
          return {
            id: r.id,
            revision: r.revision,
            active,
            company: active ? r.company : "",
            email: r.email,
            eventId: r.google?.eventId,
            pending: r.google?.pending?.key,
            previous: r.google?.previous,
            slot: active && r.meeting ? (googleSlot(r.meeting) ?? undefined) : undefined,
          };
        }),
      });
    }
    const plan = reconcile(rows, data, new Date(), randomUUID());
    if (!("row" in plan)) return result({ action: plan.action });
    if ((await writeOutreach([plan.row])) !== 1) return result({ action: "hold" });
    revalidatePath("/partnerships");
    revalidatePath("/partnerships/sync");
    if ("key" in plan)
      return result({
        action: plan.action,
        target: plan.target,
        key: plan.key,
        revision: plan.row.revision + 1,
        eventId: plan.row.google?.eventId,
      });
    return result({ action: plan.action });
  } catch {
    return reject(503);
  }
}
