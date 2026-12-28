import { run } from "@/lib/newsletter-delivery";
export const maxDuration = 60;
export async function GET(req: Request) {
  const token = process.env.CRON_SECRET;
  if (!token || req.headers.get("authorization") !== "Bearer " + token)
    return new Response(null, { status: 403 });
  const rows = await run();
  return Response.json(rows, {
    status: rows.some((r) => r.includes("review_")) ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
