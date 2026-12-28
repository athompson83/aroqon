"use server";
import { isOwner } from "@/lib/auth";
import { writeBusiness } from "@/lib/business-storage";
import { revalidatePath } from "next/cache";

export async function saveBusiness(input: unknown) {
  try {
    if (!(await isOwner())) return { ok: false as const, error: "Not signed in" };
    const result = await writeBusiness(input);
    if (result.ok) revalidatePath("/business");
    return result;
  } catch {
    return { ok: false as const, error: "Business records unavailable. Refresh before retrying." };
  }
}
