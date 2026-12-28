import { countAudience } from "@/lib/audience-counter";
import { acceptPartnership } from "@/lib/hq";
import { partnershipSubmission } from "@/lib/partnerships";
import { createHash } from "node:crypto";
const sites = new Map([
  ["https://the-239.vercel.app", "the-239"],
  ["https://the-ai-signal-three.vercel.app", "the-ai-signal"],
]);
const recent = new Map<string, number>();
export async function POST(req: Request) {
  const origin = req.headers.get("origin") || "",
    site = sites.get(origin);
  const size = Number(req.headers.get("content-length"));
  const deny = (status = 400) =>
    new Response(null, {
      status,
      headers: site ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {},
    });
  if (!site || !(size > 0 && size <= 16000)) return deny(403);
  const type = req.headers.get("content-type") || "";
  if (type.startsWith("text/plain")) {
    if (size > 80 || req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1")
      return deny(403);
    const event = await req.text();
    if (
      !event.endsWith(".qa") &&
      /bot|crawl|preview|spider|headless/i.test(req.headers.get("user-agent") || "")
    )
      return deny(403);
    if (
      !/^(visit|signup_click|sponsor_open|share_click|calculator_click)\.(friend|sister|newsletter|search|social|external|direct|qa)$/.test(
        event,
      )
    )
      return deny();
    try {
      return deny((await countAudience(site, [event])) ? 204 : 503);
    } catch {
      return deny(502);
    }
  }
  if (!type.startsWith("application/x-www-form-urlencoded")) return deny();
  const f = new URLSearchParams(await req.text());
  const back = (path: string) => Response.redirect(origin + "/sponsor/" + path + "/", 303);
  if (f.get("website") || f.get("consent") !== "yes") return deny();
  const key = req.headers.get("x-forwarded-for")?.split(",")[0] || "";
  if ((recent.get(key) || 0) > Date.now()) return back("retry");
  const fields = {
    source: site,
    name: f.get("name"),
    company: f.get("company"),
    email: f.get("email")?.trim().toLowerCase(),
    message: f.get("message"),
  };
  const h = createHash("sha256").update(JSON.stringify(fields)).digest("hex");
  const submissionId =
    h.slice(0, 8) +
    "-" +
    h.slice(8, 12) +
    "-4" +
    h.slice(13, 16) +
    "-a" +
    h.slice(17, 20) +
    "-" +
    h.slice(20, 32);
  const input = partnershipSubmission.safeParse({ ...fields, submissionId });
  if (!input.success) return back("retry");
  if (recent.size > 2000) recent.clear();
  recent.set(key, Date.now() + 15000);
  try {
    const state = await acceptPartnership(input.data);
    return back(state === "conflict" ? "retry" : "received");
  } catch {
    return back("retry");
  }
}
