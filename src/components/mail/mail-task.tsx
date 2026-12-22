"use client";

import Link from "next/link";
import { useState } from "react";
import { ListPlus, SquareCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MailItem } from "@/lib/mail-organize";
import { mailTaskAction } from "@/lib/mail-task";

type TaskState = Extract<Awaited<ReturnType<typeof mailTaskAction>>, { ok: true }>["data"];

export function MailTask({ mail }: { mail: MailItem }) {
  return <TaskForm key={`${mail.direction}-${mail.id}`} mail={mail} />;
}

function TaskForm({ mail }: { mail: MailItem }) {
  const [state, setState] = useState<TaskState | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const verb = mail.direction === "received" ? "Review" : "Follow up on";
  const subject =
    mail.category === "Auth" || /\b(code|otp|password|\d{4,8})\b/i.test(mail.subject)
      ? "email"
      : mail.subject.replace(/\s+/g, " ").trim() || "email";

  async function checkOrCreate(form?: FormData) {
    if (pending) return;
    setPending(true);
    setError(null);
    const task = form && {
      title: form.get("title"),
      project_slug: form.get("project") || null,
      priority: form.get("priority"),
      due_on: form.get("due") || null,
    };
    const run = () => mailTaskAction({ id: mail.id, direction: mail.direction, task });
    try {
      // Serialize saves across tabs so the second request sees the first task.
      const result =
        task && navigator.locks
          ? await navigator.locks.request(`mail-task:${mail.direction}:${mail.id}`, run)
          : await run();
      if (result.ok) setState(result.data);
      else setError(result.error);
    } catch {
      setError("Could not reach HQ. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="px-4 pb-2 text-xs">
      {!state && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => checkOrCreate()}
        >
          <ListPlus aria-hidden="true" />
          {pending ? "Checking tasks…" : "Create task"}
        </Button>
      )}
      {state?.kind === "linked" && (
        <div role="status" className="flex items-center gap-2">
          <SquareCheck aria-hidden="true" className="size-4" />
          {state.existing ? "Task already linked" : "Task created"}
          <Link className="underline underline-offset-2" href={`/todo#task-${state.taskId}`}>
            View task
          </Link>
        </div>
      )}
      {state?.kind === "archived" && (
        <p role="status">A task is already linked to this email and is no longer on the board.</p>
      )}
      {state?.kind === "draft" && (
        <form
          aria-label="Create task from email"
          onSubmit={(event) => {
            event.preventDefault();
            void checkOrCreate(new FormData(event.currentTarget));
          }}
        >
          <fieldset disabled={pending} className="flex min-w-0 flex-wrap items-center gap-2">
            <Input
              aria-label="Task title"
              name="title"
              required
              maxLength={300}
              className="h-8"
              defaultValue={`${verb} ${subject}`.slice(0, 300)}
            />
            <select
              aria-label="Project"
              name="project"
              defaultValue={state.projects.find((p) => p.slug === mail.project)?.slug ?? ""}
              className="h-8 min-w-0 max-w-full grow basis-36 rounded-md border bg-background px-2"
            >
              <option value="">No project</option>
              {state.projects.map(({ slug, name }) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Priority"
              name="priority"
              defaultValue={{ urgent: "p1", normal: "p2", low: "p3" }[mail.priority]}
              className="h-8 rounded-md border bg-background px-2"
            >
              {["p0", "p1", "p2", "p3"].map((priority) => (
                <option key={priority} value={priority}>
                  {priority.toUpperCase()}
                </option>
              ))}
            </select>
            <Input
              aria-label="Due date"
              name="due"
              type="date"
              className="h-8 w-36 px-2 md:text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setError(null);
                setState(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm">
              {pending ? "Saving…" : "Create task"}
            </Button>
          </fieldset>
        </form>
      )}
      {error && (
        <p className="mt-2 text-bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
