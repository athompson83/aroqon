import { probeResponse, unwrapProbe } from "@/lib/scrubs-probe";
import { timingSafeEqual } from "node:crypto";
import { notesEvent } from "@/lib/field-notes";
import { addFreeStep, addNremtStage, recordNotesConversion } from "@/lib/hq";
import { serverStep } from "@/lib/nremt-funnel";

// Only the storefront server can report verified outcomes. No public read path.
export async function POST(req: Request) {
  const token = process.env.NREMT_EVENT_KEY;
  const supplied = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + token);
  if (
    !token ||
    token.length < 40 ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return new Response(null, { status: 403 });
  const n = Number(req.headers.get("content-length"));
  if (!(n > 0 && n < 240) || !req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 400 });
  const raw = unwrapProbe(req, await req.text());
  let event;
  try {
    event = raw && JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = serverStep.safeParse(event);
  if (!parsed.success) return new Response(null, { status: 400 });
  if (req.headers.has("x-hq-probe")) {
    if (req.headers.get("origin") !== "https://masterthenremt.com")
      return new Response(null, { status: 403 });
    return probeResponse(req, "master-the-nremt", "funnel", parsed.data);
  }
  const { stage, path, receipt } = parsed.data;
  const { entry, link } = parsed.data;
  const saved = await addNremtStage(stage, path, receipt).catch(() => false);
  // Optional metadata stays outside the existing strict body contract.
  // Existing deployments can continue to handle the same verified outcomes.
  if (saved && req.headers.has("x-nremt-notes")) {
    const note = notesEvent.safeParse({
      stage,
      topic: req.headers.get("x-nremt-notes"),
      match: req.headers.get("x-nremt-match"),
    });
    if (
      note.success &&
      !(await recordNotesConversion(stage, receipt, note.data.topic, note.data.match).catch(
        () => false,
      ))
    ) {
      console.warn("notes_conversion_unavailable", stage);
    }
  }
  const ok =
    saved &&
    (!(entry || link) ||
      (await addFreeStep(stage, entry ?? null, link ?? receipt).catch(() => false)));
  return new Response(null, {
    status: ok ? 204 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
