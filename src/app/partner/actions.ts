"use server";
import "server-only";
import { headers } from "next/headers";
import { sites } from "@/lib/partner-sites";
import { partnershipSubmission } from "@/lib/partnerships";
import { createHmac } from "node:crypto";
const windows = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (windows.get(ip) ?? []).filter((t) => now - t < 600000);
  if (recent.length >= 6) return true;
  if (windows.size >= 4096) windows.delete(windows.keys().next().value!);
  windows.set(ip, [...recent, now]);
  return false;
}
export async function submitProposal(
  source: string,
  id: string,
  time: number,
  signature: string,
  data: FormData,
) {
  const key = process.env.HQ_PARTNERSHIP_INGEST_TOKEN;
  const failed = "We couldn’t save your inquiry. Your text is still here. Please try again.";
  if (!key || key.length < 32 || !sites.some((s) => s.slug === source) || data.get("website"))
    return failed;
  const expected = createHmac("sha256", key)
    .update(JSON.stringify([source, id, time]))
    .digest("hex");
  if (signature !== expected || Date.now() - time > 7200000)
    return "Please refresh this page and try again. This form has expired.";
  if (Date.now() - time < 2000) return "Please wait a few seconds and try again.";
  const h = await headers();
  if (h.get("origin") !== "https://hq.aroqon.com") return failed;
  const input = partnershipSubmission.safeParse({
    source,
    submissionId: id,
    name: data.get("name"),
    company: data.get("company"),
    email: data.get("email"),
    message: data.get("message"),
  });
  if (!input.success) return "Check your contact details and fill in every field.";
  if (limited(h.get("x-vercel-forwarded-for") ?? h.get("x-real-ip") ?? "unknown"))
    return "Please wait ten minutes before trying again.";
  try {
    const response = await fetch("https://hq.aroqon.com/api/partnership-inquiries", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify(input.data),
      signal: AbortSignal.timeout(14000),
    });
    if (response.status === 409)
      return "Your earlier inquiry was saved. Reload to start a separate inquiry.";
    if ((response.status === 201 || response.status === 200) && (await response.json()).ok === true)
      return "saved";
  } catch {}
  return failed;
}
