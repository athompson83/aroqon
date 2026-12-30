import { timingSafeEqual } from "node:crypto";
import { addFreeStep, addNremtStage } from "@/lib/hq";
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
  const parsed = serverStep.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { stage, path, receipt } = parsed.data;
  const { entry, link } = parsed.data;
  const results = await Promise.all([
    addNremtStage(stage, path, receipt).catch(() => false),
    entry || link ? addFreeStep(stage, entry ?? null, link ?? receipt).catch(() => false) : true,
  ]);
  const ok = results.every(Boolean);
  return new Response(null, {
    status: ok ? 204 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
