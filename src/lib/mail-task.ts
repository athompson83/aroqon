import "server-only";
import { get, put, BlobNotFoundError } from "@vercel/blob";

import { z } from "zod";

import { loadDashboard } from "./hq";
import { TaskInput } from "./hq-types";

const MailTaskInput = z.strictObject({
  id: z.uuid(),
  direction: z.enum(["received", "sent"]),
  task: TaskInput.pick({ title: true, project_slug: true, priority: true, due_on: true })
    .required()
    .strict()
    .optional(),
});

type Result =
  | { ok: true; data: { kind: "draft"; projects: { slug: string; name: string }[] } }
  | { ok: true; data: { kind: "linked"; taskId: string; existing: boolean } }
  | { ok: true; data: { kind: "archived" } }
  | { ok: false; error: string };

// Opening the form is read-only. Check again on save in case a task was
// created while the owner was editing. Never store the body or recipients.
export async function linkMailTask(
  input: unknown,
  saveTaskAction: (
    input: unknown,
  ) => Promise<{ ok: true; data: { id: string } } | { ok: false; error: string }>,
): Promise<Result> {
  try {
    const parsed = MailTaskInput.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Check the message and task details." };
    const { id, direction, task } = parsed.data;
    const detail = `/mail?message=${id}&folder=${direction === "sent" ? "sent" : "inbox"}`;
    const { tasks, triage, projects } = await loadDashboard();
    const linked = triage.find((t) => t.email_id === id && t.direction === direction)?.task_id;
    const existing = tasks.find(
      (t) =>
        t.id === linked ||
        t.detail === detail ||
        t.source_url === detail ||
        t.source_url === `https://hq.aroqon.com${detail}`,
    );
    if (existing) {
      return { ok: true, data: { kind: "linked", taskId: existing.id, existing: true } };
    }
    if (linked) return { ok: true, data: { kind: "archived" } };
    // Keep a private, immutable association after HQ archives the task.
    const key = "mail-task-links/" + direction + "/" + id + ".json";
    const record = await get(key, { access: "private", useCache: false }).catch((e) => {
      if (e instanceof BlobNotFoundError) return null;
      throw e;
    });
    if (record) {
      if (!record.stream) throw new Error();
      const { taskId } = z
        .object({ taskId: z.uuid() })
        .parse(await new Response(record.stream).json());
      const present = tasks.find((t) => t.id === taskId);
      if (present) return { ok: true, data: { kind: "linked", taskId, existing: true } };
      return { ok: true, data: { kind: "archived" } };
    }
    if (!task) {
      return {
        ok: true,
        data: { kind: "draft", projects: projects.map(({ slug, name }) => ({ slug, name })) },
      };
    }
    if (task.project_slug !== null && !projects.some((p) => p.slug === task.project_slug)) {
      return { ok: false, error: "Choose an available project or No project." };
    }

    const result = await saveTaskAction({ ...task, owner: "owner", detail });
    if (!result.ok) return { ok: false, error: "Could not save the task. Please try again." };
    await put(key, JSON.stringify({ taskId: result.data.id }), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: "application/json",
    }).catch(() => undefined);
    return { ok: true, data: { kind: "linked", taskId: result.data.id, existing: false } };
  } catch {
    return { ok: false, error: "Could not check tasks. Please try again." };
  }
}
