"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { saveTaskAction } from "@/lib/actions";
import type { Task } from "@/lib/hq-types";

type Props = {
  id: string;
  name: string;
  tasks: Pick<Task, "id" | "title" | "status" | "due_on" | "priority">[] | null;
};

const normalize = (title: string) => title.trim().replace(/\s+/g, " ").toLowerCase();
const field = "h-10 min-w-0 rounded-lg border bg-card px-3 text-sm";
const link = "font-medium text-teal-700 hover:underline dark:text-teal-300";

export function FollowUps(props: Props) {
  // Keep a draft tied to the app even if the parent reuses its detail panel.
  return <TaskList key={props.id} {...props} />;
}

function TaskList({ id, name, tasks }: Props) {
  const prefix = `[App ${id}] `;
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const saving = useRef(false);

  function save(taskId?: string) {
    if (!tasks || pending || saving.current) return;
    const fullTitle = prefix + title.trim();
    if (!taskId) {
      if (!title.trim()) return setNotice("Enter a follow-up first.");
      if (tasks.some((task) => normalize(task.title) === normalize(fullTitle))) {
        return setNotice("This follow-up is already open.");
      }
    }
    saving.current = true;
    setNotice("");
    startTransition(async () => {
      try {
        const result = await saveTaskAction(
          taskId
            ? { id: taskId, status: "done" }
            : {
                title: fullTitle,
                detail: `${name} · https://appstoreconnect.apple.com/apps/${id}/distribution`,
                owner: "owner",
                priority: "p2",
                status: "open",
                due_on: due || null,
              },
        );
        if (!result.ok) {
          setNotice("Could not save. Check HQ To-do before trying again.");
          return;
        }
        if (!taskId) {
          setTitle("");
          setDue("");
        }
        setNotice(taskId ? "Follow-up completed." : "Added to HQ To-do.");
      } catch {
        setNotice("Save unconfirmed. Check HQ To-do before trying again.");
      } finally {
        saving.current = false;
      }
    });
  }

  return (
    <section aria-label={`${name} follow-ups`} className="min-w-0 space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Follow-ups{tasks?.length ? ` (${tasks.length})` : ""}</h3>
        <Link href="/todo" className={link}>
          HQ To-do →
        </Link>
      </div>
      {!tasks ? (
        <p className="text-muted-foreground">Follow-ups are temporarily unavailable.</p>
      ) : (
        <>
          {tasks.length > 0 && (
            <ul className="divide-y">
              {tasks.map((task) => {
                const label = task.title.slice(prefix.length);
                return (
                  <li key={task.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="[overflow-wrap:anywhere]">{label}</p>
                      <p className="text-xs text-muted-foreground">
                        {task.priority.toUpperCase()}
                        {task.status === "blocked" && " · Blocked"}
                        {task.status === "doing" && " · In progress"}
                        {task.due_on && ` · Due ${task.due_on}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={pending}
                      aria-label={`Mark ${label} done`}
                      onClick={() => save(task.id)}
                      className={link + " py-2 disabled:opacity-50"}
                    >
                      Done
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <input
              required
              disabled={pending}
              maxLength={300 - prefix.length}
              aria-label={`New follow-up for ${name}`}
              placeholder="What needs to happen next?"
              className={field + " flex-[2_1_14rem]"}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setNotice("");
              }}
            />
            <label className="flex min-w-0 flex-[1_1_12rem] items-center gap-2 text-muted-foreground">
              Due
              <input
                type="date"
                disabled={pending}
                aria-label={`Due date for ${name} (optional)`}
                className={field + " flex-1 text-foreground"}
                value={due}
                onChange={(event) => setDue(event.target.value)}
              />
            </label>
            <button
              type="submit"
              disabled={pending || !title.trim()}
              className="h-10 rounded-lg bg-teal-700 px-4 font-medium text-white hover:bg-teal-800 disabled:opacity-50"
            >
              Add
            </button>
          </form>
          <p role="status" className="text-xs text-muted-foreground empty:hidden">
            {pending ? "Saving…" : notice}
          </p>
        </>
      )}
    </section>
  );
}
