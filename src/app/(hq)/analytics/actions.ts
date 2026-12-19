"use server";

import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { importReach } from "@/lib/hq";

export async function upload(form: FormData) {
  if (!(await isOwner())) redirect("/login");
  let ok = false;
  try {
    const raw = form.get("snapshot");
    if (typeof raw === "string" && raw.length < 250000)
      ok = await importReach(JSON.parse(raw));
  } catch {
    ok = false;
  }
  redirect(ok ? "/analytics?import=saved" : "/analytics?import=invalid");
}
