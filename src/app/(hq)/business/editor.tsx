"use client";
import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  LockKeyhole,
  Save,
  ShieldCheck,
} from "lucide-react";
import {
  MILESTONES,
  annualReport,
  complianceSummary,
  filingState,
  type BusinessRecord,
} from "@/lib/business";
import { Panel } from "@/components/hq/ui";
import { saveBusiness } from "./actions";
import { cn } from "@/lib/utils";

type Snapshot = { record: BusinessRecord; updatedAt: string | null; revision: string | null };
const field =
  "mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border bg-background px-3 py-2 text-sm text-foreground";
const label = "block min-w-0 text-xs font-semibold text-muted-foreground";
const statuses = {
  not_reviewed: "Not reviewed",
  in_progress: "In progress",
  done: "Completed",
} as const;
const formatDate = (d: string) =>
  d
    ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Not recorded";
const External = ({ href, children }: { href: string; children: React.ReactNode }) =>
  href.startsWith("/") ? (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
    >
      {children}
      <ArrowUpRight size={14} aria-hidden />
    </Link>
  ) : (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
    >
      {children}
      <ArrowUpRight size={14} aria-hidden />
    </a>
  );

export function BusinessEditor({ initial, today }: { initial: Snapshot; today: string }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial.record);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const report = annualReport(saved.record, today);
  const status = filingState(saved.record, today);
  const summary = complianceSummary(saved.record, today);
  const dirty = JSON.stringify(saved.record) !== JSON.stringify(draft);

  function change<K extends keyof BusinessRecord>(key: K, value: BusinessRecord[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setNotice("");
  }
  function updateMilestone(
    key: BusinessRecord["milestones"][number]["key"],
    value: Partial<Omit<BusinessRecord["milestones"][number], "key">>,
  ) {
    setDraft((current) => ({
      ...current,
      milestones: current.milestones.map((m) => (m.key === key ? { ...m, ...value } : m)),
    }));
    setNotice("");
  }
  function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy.current || !dirty) return;
    busy.current = true;
    setNotice("");
    setError(false);
    start(async () => {
      try {
        const result = await saveBusiness({ revision: saved.revision, record: draft });
        if (!result.ok) {
          setError(true);
          setNotice(result.error);
          return;
        }
        setSaved(result.data);
        setDraft(result.data.record);
        setNotice("Saved and verified in private business records.");
      } catch {
        setError(true);
        setNotice("Save unconfirmed. Reload and check the record before retrying.");
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <form id="company-record" onSubmit={save} className="scroll-mt-20 space-y-5">
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel
          title="Company record"
          action={
            <span className="inline-flex items-center gap-1">
              <LockKeyhole size={13} aria-hidden /> Owner only
            </span>
          }
        >
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-xl bg-muted/70 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-primary">
                <Building2 size={23} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-semibold [overflow-wrap:anywhere]">{saved.record.legalName}</p>
                <p className="text-xs text-muted-foreground">Florida limited liability company</p>
              </div>
            </div>
            <span
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-semibold",
                saved.record.filingStatus === "confirmed"
                  ? "bg-good/10 text-good"
                  : "bg-warn/10 text-warn",
              )}
            >
              {status}
            </span>
          </div>
          <fieldset disabled={pending} className="grid min-w-0 gap-4 sm:grid-cols-2">
            <label className={label}>
              Legal company name
              <input
                required
                maxLength={140}
                className={field}
                value={draft.legalName}
                onChange={(e) => change("legalName", e.target.value)}
              />
            </label>
            <label className={label}>
              State filing status
              <select
                className={field}
                value={draft.filingStatus}
                onChange={(e) =>
                  change("filingStatus", e.target.value as BusinessRecord["filingStatus"])
                }
              >
                <option value="not_recorded">Not recorded</option>
                <option value="confirmed">Filing confirmed</option>
              </select>
            </label>
            <label className={label}>
              Florida document number
              <input
                required={draft.filingStatus === "confirmed"}
                pattern="L[0-9]{11}"
                maxLength={12}
                spellCheck={false}
                className={field}
                value={draft.documentNumber}
                onChange={(e) => change("documentNumber", e.target.value.toUpperCase())}
                placeholder="State filing number"
              />
            </label>
            <label className={label}>
              Filed on
              <input
                required={draft.filingStatus === "confirmed"}
                type="date"
                className={field}
                value={draft.filedOn}
                onChange={(e) => change("filedOn", e.target.value)}
              />
            </label>
            <label className={label}>
              Effective on
              <input
                required={draft.filingStatus === "confirmed"}
                type="date"
                className={field}
                value={draft.effectiveOn}
                onChange={(e) => change("effectiveOn", e.target.value)}
              />
            </label>
            <label className={label}>
              State confirmation received
              <input
                required={draft.filingStatus === "confirmed"}
                type="date"
                className={field}
                value={draft.verifiedOn}
                onChange={(e) => change("verifiedOn", e.target.value)}
              />
            </label>
            <label className={label}>
              Last annual report filed (year)
              <input
                type="number"
                inputMode="numeric"
                min={draft.effectiveOn ? Number(draft.effectiveOn.slice(0, 4)) + 1 : 1900}
                max={Number(today.slice(0, 4))}
                className={field}
                value={draft.lastAnnualReportYear ?? ""}
                onChange={(e) =>
                  change("lastAnnualReportYear", e.target.value ? Number(e.target.value) : null)
                }
                placeholder="Not recorded"
              />
            </label>
          </fieldset>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
            <External href="https://search.sunbiz.org/Inquiry/CorporationSearch/ByName">
              Sunbiz entity search
            </External>
            <External href="/files">File supporting records</External>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            This is an internal record, not a live certificate of status. Keep SSNs, EINs, account
            numbers and credentials out of this form.
          </p>
        </Panel>
        <div className="grid min-w-0 content-start gap-4">
          <Panel title="Compliance calendar" action={<CalendarDays size={18} aria-hidden />}>
            {report ? (
              <div className="rounded-xl border bg-background/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Next annual report to verify
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{formatDate(report.due)}</p>
                <p
                  className={cn(
                    "mt-1 text-sm font-medium",
                    report.status === "Upcoming" ? "text-muted-foreground" : "text-warn",
                  )}
                >
                  {report.status}
                </p>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  Florida&apos;s reporting window is Jan 1 through May 1 beginning in the year after
                  the effective year. This calculation uses your saved record; verify state status
                  before filing.
                </p>
              </div>
            ) : (
              <p className="rounded-xl border bg-background/50 p-4 text-sm text-muted-foreground">
                Save a confirmed filing and effective date to calculate the first annual report
                deadline.
              </p>
            )}
            <div className="mt-3">
              <External href="https://dos.fl.gov/sunbiz/manage-business/efile/annual-report/">
                Official annual report information
              </External>
            </div>
          </Panel>
          <Panel title="Business readiness" action={<ShieldCheck size={18} aria-hidden />}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-3xl font-semibold tabular-nums">
                {summary.complete}
                <span className="text-base text-muted-foreground"> / {summary.total}</span>
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                Owner-marked complete
              </span>
            </div>
            <progress
              className="mt-3 h-2.5 w-full overflow-hidden rounded-full accent-primary"
              aria-label="Checklist completion"
              max={summary.total}
              value={summary.complete}
            />
            <p
              className={cn(
                "mt-3 text-sm",
                summary.overdue ? "font-semibold text-warn" : "text-muted-foreground",
              )}
            >
              {summary.overdue
                ? summary.overdue + " checklist date(s) overdue"
                : "No overdue dates recorded"}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              This is a personal checklist, not a legal or tax compliance certification.
            </p>
          </Panel>
        </div>
      </div>
      <Panel
        title="Business setup and ongoing responsibilities"
        action={<span className="text-xs">Save to record changes</span>}
      >
        <div className="grid min-w-0 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {MILESTONES.map((m) => {
            const current = draft.milestones.find((entry) => entry.key === m.key)!;
            const overdue = current.status !== "done" && current.dueOn && current.dueOn < today;
            return (
              <article
                key={m.key}
                className="flex min-w-0 flex-col gap-3 rounded-xl border bg-background/40 p-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-xl",
                      current.status === "done" ? "bg-good/10 text-good" : "bg-accent text-primary",
                    )}
                  >
                    {current.status === "done" ? (
                      <CheckCircle2 size={20} aria-hidden />
                    ) : (
                      <FileText size={19} aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold leading-snug">{m.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{m.detail}</p>
                  </div>
                </div>
                <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                  <label className={label}>
                    Status
                    <select
                      disabled={pending}
                      className={field}
                      value={current.status}
                      onChange={(e) =>
                        updateMilestone(m.key, { status: e.target.value as typeof current.status })
                      }
                    >
                      {Object.entries(statuses).map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={label}>
                    Target date
                    <input
                      type="date"
                      disabled={pending}
                      className={field}
                      value={current.dueOn}
                      onChange={(e) => updateMilestone(m.key, { dueOn: e.target.value })}
                    />
                  </label>
                </div>
                <label className={label}>
                  Non-sensitive notes
                  <textarea
                    disabled={pending}
                    className={field + " resize-y"}
                    maxLength={500}
                    rows={2}
                    value={current.note}
                    onChange={(e) => updateMilestone(m.key, { note: e.target.value })}
                    placeholder="Next step or location of supporting evidence"
                  />
                </label>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                  <External href={m.url}>{m.link}</External>
                  {overdue && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-warn">
                      <Clock size={13} aria-hidden /> Overdue
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </Panel>
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/95 p-3 shadow-sm backdrop-blur-xl",
          (dirty || pending || error) && "sticky bottom-3 z-10",
        )}
      >
        <div className="min-w-0 text-xs text-muted-foreground">
          <p>
            {dirty
              ? "Unsaved changes"
              : saved.updatedAt
                ? "Private record saved"
                : "No company record saved yet"}
          </p>
          <p
            role="status"
            aria-live="polite"
            className={cn("mt-1 empty:hidden", error ? "text-destructive" : "text-good")}
          >
            {notice}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!dirty || pending}
            onClick={() => {
              setDraft(saved.record);
              setNotice("");
            }}
            className="min-h-11 rounded-xl border bg-background px-4 text-sm font-semibold disabled:opacity-50"
          >
            Discard edits
          </button>
          <button
            type="submit"
            disabled={!dirty || pending}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            <Save size={16} aria-hidden />
            {pending ? "Saving..." : "Save business record"}
          </button>
        </div>
      </div>
    </form>
  );
}
