import { z } from "zod";

const lists = new Map([
  ["https://the-239.vercel.app", "579d4a4b-e038-4f4b-af28-5db4af141d3c"],
  ["https://the-ai-signal-three.vercel.app", "599ebbb7-e00b-4317-bc61-6105c33502cb"],
]);
const recent = new Map<string, number>();
export async function POST(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  const segment = lists.get(origin);
  if (
    !segment ||
    !req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") ||
    Number(req.headers.get("content-length") || 9999) > 1600
  )
    return new Response(null, { status: 403 });
  const back = (state: string) => Response.redirect(origin + "/subscribe/" + state + "/", 303);
  const form = new URLSearchParams(await req.text());
  const parsed = z.email().max(254).safeParse(form.get("email")?.trim().toLowerCase());
  if (!parsed.success || form.get("consent") !== "yes" || form.get("website")) return back("retry");
  const ip = req.headers.get("x-real-ip") || "unknown";
  const now = Date.now();
  if ((recent.get(ip) || 0) > now) return back("retry");
  if (recent.size > 5000) recent.clear();
  recent.set(ip, now + 4000);
  const email = parsed.data;
  const url = "https://api.resend.com/contacts";
  const headers = {
    Authorization: "Bearer " + process.env.RESEND_API_KEY,
    "Content-Type": "application/json",
  };
  const call = (path: string, body?: object) =>
    fetch(url + path, {
      headers,
      cache: "no-store",
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(7000),
    });
  try {
    const path = "/" + encodeURIComponent(email);
    let lookup = await call(path);
    if (lookup.status === 404) {
      await call("", { email });
      lookup = await call(path);
    }
    if (!lookup.ok) return back("retry");
    const contact = await lookup.json();
    if (contact.unsubscribed) return back("received");
    const check = async () => {
      const r = await call(path + "/segments");
      if (!r.ok) throw new Error("List unavailable");
      return (await r.json()).data.some((s: { id: string }) => s.id === segment);
    };
    if (!(await check())) {
      await call(path + "/segments/" + segment, {});
      if (!(await check())) return back("retry");
    }
    return back("received");
  } catch {
    return back("retry");
  }
}
