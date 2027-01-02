import { probeResponse, unwrapProbe } from "@/lib/scrubs-probe";
import { checkScrubsEvent } from "@/lib/hq";
import { siteListen } from "@/lib/episode-analytics";
import { showClick, showSite } from "@/lib/show-clicks";
import { keys, signal, properties } from "@/lib/human";
import { incrementAudience } from "@/lib/hq";
import { sites, pulse } from "@/lib/reach";
import { studyEvent } from "@/lib/study-links";
import { freeStep, publicStep } from "@/lib/nremt-funnel";
import {
  recordCampaign,
  addFreeStep,
  addNremtStage,
  countShowClick,
  recordReach,
  recordScrubsEvent,
  recordStudyEvent,
} from "@/lib/hq";

export async function POST(req: Request) {
  const site = sites.get(req.headers.get("origin") ?? "");
  if (
    !site ||
    req.headers.get("sec-gpc") === "1" ||
    req.headers.get("dnt") === "1" ||
    /bot|crawler|spider|headless|lighthouse|preview|googleother|google-inspectiontool|google-safety|google-pagerenderer|facebookexternalhit|meta-externalagent|chatgpt-user|claude-user|slurp|pagespeed/i.test(
      req.headers.get("user-agent") ?? "",
    )
  ) {
    return new Response(null, { status: 403 });
  }
  const length = Number(req.headers.get("content-length"));
  if (!(length > 0 && length <= 288) || !req.headers.get("content-type")?.startsWith("text/plain"))
    return new Response(null, { status: 400 });
  const raw = unwrapProbe(req, await req.text());
  if (!raw) return new Response(null, { status: 400 });
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input))
    return new Response(null, { status: 400 });
  const { campaign, via, ...body } = input;
  if ((campaign !== undefined || via !== undefined) && body.v !== 2 && body.v !== undefined)
    return new Response(null, { status: 400 });
  const diagnostic = req.headers.has("x-hq-probe");
  const tags = campaign === undefined && via === undefined ? {} : { campaign, via };
  const countTag = (kind: string) =>
    typeof campaign === "string" &&
    typeof via === "string" &&
    campaign.length <= 100 &&
    via.length <= 24 &&
    Object.hasOwn(properties, site)
      ? recordCampaign(site, campaign, via, kind).catch(() => false)
      : false;
  if (site === "scrubs-and-shears") {
    const parsed = body.v === 2 ? signal.safeParse(body) : pulse.safeParse(body);
    if (!parsed.success || !req.headers.get("user-agent"))
      return new Response(null, { status: 400 });
    const event = parsed.data;
    const detailed = "page" in event;
    const kinds = detailed
      ? ["view", "engaged", "amazon"]
      : ["download", "quiz_start", "quiz_complete", "referral_click"];
    if (!kinds.includes(event.kind)) return new Response(null, { status: 400 });
    if (req.headers.has("x-hq-probe")) {
      const checked = await checkScrubsEvent(event).catch(() => false);
      return new Response(null, {
        status: checked ? 204 : 503,
        headers: {
          "X-HQ-Probe-Result": checked ? "rolled-back" : "failed",
          "Access-Control-Allow-Origin": req.headers.get("origin")!,
          "Cache-Control": "no-store",
        },
      });
    }
    const ok = await recordScrubsEvent(
      event.channel,
      event.kind,
      detailed ? event.page : null,
      detailed ? event.gap : 0,
    ).catch(() => false);
    if (ok) await countTag(event.kind);
    return new Response(null, {
      status: ok ? 204 : 503,
      headers: {
        "Access-Control-Allow-Origin": req.headers.get("origin")!,
        Vary: "Origin",
        "Cache-Control": "no-store",
      },
    });
  }
  if (body?.v === 7) {
    const step = freeStep.safeParse(body);
    if (
      !step.success ||
      req.headers.get("origin") !== "https://masterthenremt.com" ||
      !req.headers.get("user-agent")
    )
      return new Response(null, { status: 400 });
    if (diagnostic) return probeResponse(req, site, "free", step.data);
    const ok = await addFreeStep(step.data.stage, step.data.entry, null).catch(() => false);
    return new Response(null, { status: ok ? 204 : 503, headers: { "Cache-Control": "no-store" } });
  }
  if (body?.v === 6) {
    const step = publicStep.safeParse(body);
    if (
      !step.success ||
      req.headers.get("origin") !== "https://masterthenremt.com" ||
      !req.headers.get("user-agent")
    )
      return new Response(null, { status: 400 });
    if (diagnostic) return probeResponse(req, site, "funnel", step.data);
    const ok = await addNremtStage(step.data.stage, step.data.path, null).catch(() => false);
    return new Response(null, {
      status: ok ? 204 : 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (body?.v === 5) {
    const event = studyEvent(req.headers.get("origin"), body);
    if (!event || !req.headers.get("user-agent")) return new Response(null, { status: 400 });
    if (diagnostic) return probeResponse(req, site, "study", event);
    const ok = await recordStudyEvent(site, event.channel, event.kind).catch(() => false);
    return new Response(null, {
      status: ok ? 204 : 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (body?.v === 4) {
    const parsed = siteListen.safeParse(body);
    if (site !== showSite || !parsed.success || !req.headers.get("user-agent"))
      return new Response(null, { status: 400 });
    const labels = ["listen60 hotwash " + parsed.data.episode];
    if (diagnostic) return probeResponse(req, site, "audience", { labels });
    const ok = await incrementAudience(site, labels).catch(() => false);
    return new Response(null, {
      status: ok ? 204 : 503,
      headers: {
        "Access-Control-Allow-Origin": req.headers.get("origin")!,
        Vary: "Origin",
        "Cache-Control": "no-store",
      },
    });
  }
  if (body?.v === 3) {
    const parsed = showClick.safeParse(body);
    if (site !== showSite || !parsed.success || !req.headers.get("user-agent"))
      return new Response(null, { status: 400 });
    const { show, platform } = parsed.data;
    if (diagnostic) return probeResponse(req, site, "show", parsed.data);
    const ok = await countShowClick(show, platform).catch(() => false);
    return new Response(null, {
      status: ok ? 204 : 503,
      headers: {
        "Access-Control-Allow-Origin": req.headers.get("origin")!,
        Vary: "Origin",
        "Cache-Control": "no-store",
      },
    });
  }
  if (body?.v === 2) {
    const parsed = signal.safeParse(body);
    if (!parsed.success || !Object.hasOwn(properties, site) || !req.headers.get("user-agent"))
      return new Response(null, { status: 400 });
    const event = parsed.data;
    const channel = event.channel === "newsletter" ? "owned" : event.channel;
    const kind = event.kind === "newsletter" ? "signup" : event.kind;
    const labels = keys(event);
    if (diagnostic)
      return probeResponse(req, site, "audience", {
        channel,
        kind,
        labels,
        original: event.kind,
        ...tags,
      });
    const recorded = await incrementAudience(site, labels, channel, kind).catch(() => false);
    if (recorded) await countTag(event.kind);
    return new Response(null, {
      status: recorded ? 204 : 503,
      headers: {
        "Access-Control-Allow-Origin": req.headers.get("origin")!,
        Vary: "Origin",
        "Cache-Control": "no-store",
      },
    });
  }
  const v = pulse.safeParse(body);
  if (!v.success) return new Response(null, { status: 400 });
  if (["quiz_start", "quiz_complete", "referral_click"].includes(v.data.kind))
    return new Response(null, { status: 400 });
  if (diagnostic) return probeResponse(req, site, "pulse", { ...v.data, ...tags });
  const [ok] = await Promise.all([
    recordReach(site, v.data.channel, v.data.kind).catch(() => false),
    countTag(v.data.kind),
  ]);
  return new Response(null, { status: ok ? 204 : 503 });
}
