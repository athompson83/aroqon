import { checkedSite, runTracking } from "@/lib/tracking-checks";
export const maxDuration = 60;
export async function GET(req: Request) {
  const token = process.env.CRON_SECRET;
  if (!token || req.headers.get("authorization") !== "Bearer " + token)
    return new Response(null, { status: 403 });
  const result = await Promise.all(
    checkedSite.options.map(async (site) => {
      try {
        const rows = await runTracking(site);
        return { site, total: rows.length, failed: rows.filter((r) => !r.ok).length };
      } catch {
        return { site, total: 0, failed: 1 };
      }
    }),
  );
  return Response.json(result, {
    status: result.some((r) => r.failed) ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
