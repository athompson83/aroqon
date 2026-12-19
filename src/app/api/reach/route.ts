import { sites, pulse } from "@/lib/reach";
import { recordReach } from "@/lib/hq";

export async function POST(req: Request) {
  const site = sites.get(req.headers.get("origin") ?? "");
  if (!site || req.headers.get("sec-gpc") === "1" || req.headers.get("dnt") === "1" ||
      /bot|crawler|spider|headless|lighthouse|preview|googleother|google-inspectiontool|google-safety|google-pagerenderer|facebookexternalhit|meta-externalagent|chatgpt-user|claude-user|slurp|pagespeed/i.test(req.headers.get("user-agent") ?? "")) {
    return new Response(null, { status: 403 });
  }
  const length = Number(req.headers.get("content-length"));
  if (!(length > 0 && length <= 128) || !req.headers.get("content-type")?.startsWith("text/plain"))
    return new Response(null, { status: 400 });
  const v = pulse.safeParse(await req.json().catch(() => null));
  if (!v.success) return new Response(null, { status: 400 });
  const ok = await recordReach(site, v.data.channel, v.data.kind).catch(() => false);
  return new Response(null, { status: ok ? 204 : 503 });
}
