"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2, TriangleAlert, X } from "lucide-react";
import { finished, type BulkChanges, type Prospect } from "@/lib/outreach";
import { bulkOutreachAction } from "./outreach-actions";

type Props = {
  rows: Prospect[];
  stages: { value: NonNullable<BulkChanges["stage"]>; label: string }[];
  onClose: (saved: boolean) => void;
};
type Result = Awaited<ReturnType<typeof bulkOutreachAction>> | { ok: false; error: string };
const field =
  "mt-1.5 block min-h-10 w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-sm font-normal";
const primary =
  "rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200";

export function BulkEditor({ rows, stages, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [stage, setStage] = useState<BulkChanges["stage"]>();
  const [reminder, setReminder] = useState("keep");
  const [date, setDate] = useState("");
  const [step, setStep] = useState("keep");
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>();
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  function close() {
    if (pending) return;
    dialog.current?.close();
    onClose(!!result);
  }

  const changes: BulkChanges = {};
  if (stage) changes.stage = stage;
  if (reminder !== "keep") changes.review = reminder === "clear" ? null : date;
  if (step !== "keep") changes.nextStep = step === "clear" ? "" : text.trim();
  const incompatible = reminder === "set" && rows.some((row) => finished(stage ?? row.stage));
  const canSave =
    Object.keys(changes).length > 0 &&
    !incompatible &&
    rows.length <= 500 &&
    (reminder !== "set" || !!date) &&
    (step !== "replace" || !!text.trim());
  const automatic =
    stage && stage !== "contacted" && stage !== "proposal"
      ? rows.filter((row) => row.due).length
      : 0;
  const reminders =
    reminder === "clear" || (stage && finished(stage))
      ? rows.filter((row) => row.review).length
      : 0;
  const steps =
    step === "keep"
      ? 0
      : rows.filter((row) => row.nextStep && row.nextStep !== changes.nextStep).length;
  const warnings = [
    automatic && `Cancel ${automatic} automatic follow-up${automatic === 1 ? "" : "s"}`,
    reminders && `Clear ${reminders} personal reminder${reminders === 1 ? "" : "s"}`,
    steps &&
      `${step === "clear" ? "Clear" : "Replace"} ${steps} existing next step${steps === 1 ? "" : "s"}`,
  ].filter(Boolean);

  function save() {
    if (!canSave || pending || result) return;
    start(async () => {
      try {
        setResult(
          await bulkOutreachAction({
            rows: rows.map(({ id, revision }) => ({ id, revision })),
            changes,
          }),
        );
      } catch {
        setResult({
          ok: false,
          error: "Save unconfirmed. Refresh and review the selected prospects before retrying.",
        });
      }
    });
  }

  const names = (ids: string[]) =>
    rows
      .filter((row) => ids.includes(row.id))
      .map((row) => row.company)
      .join(", ");
  const complete = result?.ok && !result.data.skipped.length && !result.data.unconfirmed.length;
  const count = rows.length + (rows.length === 1 ? " prospect" : " prospects");
  return (
    <dialog
      ref={dialog}
      aria-labelledby="bulk-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto overscroll-contain rounded-2xl border bg-card text-card-foreground shadow-2xl backdrop:bg-slate-950/50"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-card px-5 py-4">
        <h3 className="text-lg font-semibold" id="bulk-title">
          {result ? (complete ? "Update complete" : "Review updates") : "Edit " + count}
        </h3>
        <button
          type="button"
          disabled={pending}
          onClick={close}
          aria-label="Close bulk editor"
          className="rounded-lg border p-2 hover:bg-muted"
        >
          <X size={18} aria-hidden />
        </button>
      </header>
      {result ? (
        <div className="space-y-4 p-5 text-sm [overflow-wrap:anywhere]">
          <div role="status" className="space-y-3">
            {result.ok ? (
              <>
                <p className="flex items-center gap-2 font-semibold">
                  {complete ? (
                    <CheckCircle2 size={18} className="text-teal-600" aria-hidden />
                  ) : (
                    <TriangleAlert size={18} aria-hidden />
                  )}
                  {result.data.saved} updated · {result.data.unchanged} unchanged
                </p>
                {result.data.skipped.length > 0 && (
                  <p>
                    <strong>{result.data.skipped.length} skipped</strong> · Changed or unavailable
                    since selection. Review before retrying.
                  </p>
                )}
                {result.data.skipped.length > 0 && <p>{names(result.data.skipped)}</p>}
                {result.data.unconfirmed.length > 0 && (
                  <p>
                    <strong>{result.data.unconfirmed.length} unconfirmed</strong> · Refresh and
                    check these records before retrying.
                  </p>
                )}
                {result.data.unconfirmed.length > 0 && <p>{names(result.data.unconfirmed)}</p>}
              </>
            ) : (
              <p>{result.error}</p>
            )}
          </div>
          <div className="flex justify-end">
            <button className={primary} type="button" onClick={close}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <fieldset disabled={pending} className="min-w-0 space-y-4 p-5 text-sm">
            <details className="rounded-lg bg-muted/70 px-3 py-2.5">
              <summary className="cursor-pointer font-medium">
                View selected prospects ({rows.length})
              </summary>
              <ul className="mt-2 space-y-1 text-xs [overflow-wrap:anywhere]">
                {rows.map((row) => (
                  <li key={row.id}>{row.company}</li>
                ))}
              </ul>
            </details>
            <label className="block font-medium">
              Stage
              <select
                className={field}
                value={stage ?? ""}
                onChange={(e) => setStage(stages.find((s) => s.value === e.target.value)?.value)}
              >
                <option value="">Keep current stages</option>
                {stages.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-medium">
              Personal reminder
              <select
                className={field}
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
              >
                <option value="keep">Keep current reminders</option>
                <option value="set">Set a date</option>
                <option value="clear">Clear reminders</option>
              </select>
            </label>
            {reminder === "set" && (
              <input
                aria-label="Reminder date (Eastern time)"
                type="date"
                required
                className={field}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            )}
            <label className="block font-medium">
              Next step
              <select className={field} value={step} onChange={(e) => setStep(e.target.value)}>
                <option value="keep">Keep current next steps</option>
                <option value="replace">Set a shared next step</option>
                <option value="clear">Clear next steps</option>
              </select>
            </label>
            {step === "replace" && (
              <textarea
                aria-label="Shared next step"
                rows={2}
                maxLength={600}
                placeholder="Enter the next step for these prospects"
                className={field}
                required
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            )}
            <div aria-live="polite" className="space-y-2 text-xs leading-relaxed">
              {rows.length > 500 && <p>Use filters to select up to 500 prospects at a time.</p>}
              {incompatible && (
                <p className="font-semibold text-destructive">
                  Closed and declined prospects cannot have reminders. Choose another stage or leave
                  reminders unchanged.
                </p>
              )}
              {warnings.length > 0 && (
                <div className="rounded-lg bg-amber-500/15 p-3 text-amber-950 dark:text-amber-100">
                  <p className="flex items-center gap-2 font-semibold">
                    <TriangleAlert size={15} aria-hidden /> Review before applying
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {warnings.map((item) => (
                      <li key={String(item)}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-muted-foreground">
                Dates use Eastern time. This update sends no messages.
              </p>
            </div>
          </fieldset>
          <footer className="flex flex-wrap items-center justify-end gap-3 border-t px-5 py-4">
            <button
              type="button"
              className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted"
              disabled={pending}
              onClick={close}
            >
              Cancel
            </button>
            <button type="submit" className={primary} disabled={pending || !canSave}>
              {pending ? "Saving…" : "Apply to " + count}
            </button>
          </footer>
        </form>
      )}
    </dialog>
  );
}
