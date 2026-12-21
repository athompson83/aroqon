"use server";

import { isOwner } from "@/lib/auth";
import { readOutreach, writeOutreach } from "@/lib/hq";
import { edit, seed, transition } from "@/lib/outreach";
import { revalidatePath } from "next/cache";

export async function outreachAction(input: unknown) {
  if (!(await isOwner())) return { ok: false, error: "Sign in as the HQ owner." } as const;
  const invalid = {
    ok: false,
    error: "Check the stage, dates and message history. Refresh before retrying.",
  } as const;
  try {
    let count = 0;
    if (Array.isArray(input)) {
      const v = seed.safeParse(input);
      if (!v.success) return invalid;
      count = await writeOutreach(v.data);
    } else {
      const v = edit.safeParse(input);
      if (!v.success) return invalid;
      const row = (await readOutreach()).find((p) => p.id === v.data.id);
      if (!row) return invalid;
      const update = transition(row, v.data);
      if (!update) return invalid;
      count = await writeOutreach([update]);
      if (!count)
        return {
          ok: false,
          error: "Record already changed. Refresh and check the conversation before acting.",
        } as const;
    }
    revalidatePath("/partnerships");
    return { ok: true, data: count } as const;
  } catch {
    return {
      ok: false,
      error: "Update unconfirmed. Refresh and check the record before retrying.",
    } as const;
  }
}
