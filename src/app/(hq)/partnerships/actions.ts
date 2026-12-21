"use server";

import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { updatePartnership } from "@/lib/hq";
import { partnershipUpdate } from "@/lib/partnerships";

export async function saveInquiry(form: FormData) {
  if (!(await isOwner())) redirect("/login");
  const parsed = partnershipUpdate.safeParse({
    id: form.get("id"),
    updatedAt: form.get("updatedAt"),
    status: form.get("status"),
    notes: form.get("notes"),
  });
  if (!parsed.success) redirect("/partnerships?update=invalid");
  let result = "failed";
  try {
    result = (await updatePartnership(parsed.data)) ? "saved" : "stale";
  } catch {
    // Keep contact data and server error text out of URLs and browser responses.
  }
  redirect(`/partnerships?update=${result}`);
}
