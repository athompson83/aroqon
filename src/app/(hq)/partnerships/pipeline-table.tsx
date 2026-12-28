"use client";
import { useState, useTransition } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  MessagesSquare,
  Layers3,
  ArrowUpDown,
  Pencil,
  X,
} from "lucide-react";
import { BulkEditor } from "./bulk-editor";
import { editableStage, finished, type Prospect } from "@/lib/outreach";
import { cn } from "@/lib/utils";
import { outreachAction } from "./outreach-actions";

type Stage = Prospect["stage"];
type Editable = Exclude<Stage, "sending">;
const styles: Record<Stage, [string, string]> = {
  replied: ["Replied", "#007960"],
  meeting: ["Meeting set", "#155ab5"],
  proposal: ["Proposal", "#7552ba"],
  negotiating: ["Negotiating", "#a74288"],
  booked: ["Booked", "#267338"],
  sending: ["In progress", "#8b5803"],
  contacted: ["Contacted", "#45618c"],
  paused: ["Paused", "#99530d"],
  declined: ["Declined", "#ab4054"],
  closed: ["Closed", "#536071"],
  opted_out: ["Opted out", "#78334c"],
};
const stages = Object.keys(styles) as Stage[];
const stageOptions = stages
  .filter(editableStage)
  .map((value) => ({ value, label: styles[value][0] }));
const channels = { linkedin: "LinkedIn", gmail: "Gmail", resend: "Resend" };
const format = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const date = (day: string) => format.format(new Date(day));
const last = (row: Prospect) => row.events[row.events.length - 1];
const activity = (r: Prospect) => Date.parse(last(r).at);
const when = (p: Prospect) => p.review ?? p.due ?? "9999-12-31";
const byName = (a: Prospect, b: Prospect) => a.company.localeCompare(b.company, "en-US");
const ordering = {
  upcoming: (a: Prospect, b: Prospect) => when(a).localeCompare(when(b)) || byName(a, b),
  latest: (a: Prospect, b: Prospect) => activity(b) - activity(a) || byName(a, b),
  company: byName,
  amount: (a: Prospect, b: Prospect) => (b.amount ?? -1) - (a.amount ?? -1) || byName(a, b),
};
const schedule = ["Overdue", "Today", "Upcoming", "Unscheduled"];
function bucket(r: Prospect, today: string) {
  const day = r.review || r.due;
  return !day ? 3 : day < today ? 0 : day === today ? 1 : 2;
}
type Props = { rows: Prospect[]; today: string; onOpen: (id: string) => void };
const layout =
  "grid grid-cols-[minmax(0,1fr)_8.75rem] items-stretch lg:grid-cols-[minmax(13rem,1fr)_clamp(8.25rem,11vw,13rem)_minmax(11rem,1.5fr)_clamp(9.5rem,13vw,17rem)_clamp(6.5rem,9vw,13rem)_clamp(6rem,8vw,12rem)]";
const choice = "flex min-h-9 items-center gap-2 rounded-lg border bg-card px-2.5 text-xs";

function SelectionBox({
  label,
  count,
  total,
  disabled,
  onChange,
}: {
  label: string;
  count: number;
  total: number;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      title={label}
      className="size-4 shrink-0 cursor-pointer rounded accent-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-40 dark:accent-teal-400"
      checked={total > 0 && count === total}
      ref={(input) => {
        if (input) input.indeterminate = count > 0 && count < total;
      }}
      disabled={disabled || !total}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}

export function PipelineTable({ rows, today, onOpen }: Props) {
  const [grouping, setGrouping] = useState("stage");
  const [sort, setSort] = useState<keyof typeof ordering>("upcoming");
  const [folded, setFolded] = useState<string[]>([]);
  const [busy, start] = useTransition();
  const [status, setStatus] = useState("");
  const [selection, setSelection] = useState(new Map<string, number>());
  const [editing, setEditing] = useState<Prospect[] | null>(null);
  const groups = new Map<string, Prospect[]>();
  const order =
    grouping === "stage"
      ? stages.map((s) => styles[s][0])
      : grouping === "date"
        ? schedule
        : grouping === "channel"
          ? Object.values(channels)
          : ["All prospects"];
  for (const row of [...rows].sort(ordering[sort])) {
    const key =
      grouping === "stage"
        ? styles[row.stage][0]
        : grouping === "date"
          ? schedule[bucket(row, today)]
          : grouping === "channel"
            ? channels[last(row).channel]
            : "All prospects";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const shown = order.filter((k) => groups.has(k));
  const allFolded = shown.every((k) => folded.includes(k));
  const visible = shown
    .filter((key) => !folded.includes(key))
    .flatMap((key) => groups.get(key)!)
    .filter((row) => editableStage(row.stage));
  const isSelected = (row: Prospect) => selection.get(row.id) === row.revision;
  const selected = visible.filter(isSelected);
  // Forget hidden or refreshed records so clearing a filter cannot silently reselect them.
  if (selected.length !== selection.size) {
    setSelection(new Map(selected.map((row) => [row.id, row.revision])));
  }
  function toggle(targets: Prospect[], checked: boolean) {
    setStatus("");
    setSelection((current) => {
      const next = new Map(current);
      for (const row of targets) {
        if (checked) next.set(row.id, row.revision);
        else next.delete(row.id);
      }
      return next;
    });
  }
  function edit(row: Prospect, stage: Editable, review?: string | null) {
    if (busy || row.stage === "opted_out" || row.stage === "sending") return;
    const due = stage === "contacted" || stage === "proposal" ? row.due : null;
    const next = finished(stage) ? null : review === undefined ? row.review : review;
    const remove = [
      row.due && !due ? "automatic follow-up" : "",
      row.review && !next && finished(stage) ? "personal reminder" : "",
    ].filter(Boolean);
    if (
      remove.length &&
      !window.confirm(
        "Move " +
          row.company +
          " to " +
          styles[stage][0] +
          " and clear the " +
          remove.join(" and ") +
          "?",
      )
    )
      return;
    setStatus("Saving " + row.company + "…");
    start(async () => {
      try {
        const r = await outreachAction({
          id: row.id,
          revision: row.revision,
          mode: "edit",
          stage,
          due,
          review: next,
          note: row.note,
        });
        setStatus(r.ok ? row.company + " · Saved" : r.error);
      } catch {
        setStatus("Save unconfirmed. Refresh before retrying.");
      }
    });
  }
  return (
    <div className="space-y-4">
      <div className={cn("flex flex-wrap items-center gap-2", !rows.length && "hidden")}>
        <label
          className={cn(
            choice,
            "cursor-pointer font-medium hover:border-teal-600 hover:bg-teal-500/10",
          )}
        >
          <SelectionBox
            label="Select all visible editable prospects"
            count={selected.length}
            total={visible.length}
            disabled={busy}
            onChange={(checked) => toggle(visible, checked)}
          />
          Select visible ({visible.length})
        </label>
        <label className={choice}>
          <Layers3 size={14} aria-hidden />
          <span className="text-muted-foreground">Group</span>
          <select
            className="bg-card font-semibold"
            aria-label="Group leads by"
            value={grouping}
            onChange={(e) => {
              setGrouping(e.target.value);
              setFolded([]);
            }}
          >
            <option value="stage">Stage</option>
            <option value="date">Next date</option>
            <option value="channel">Last channel</option>
            <option value="all">None</option>
          </select>
        </label>
        <label className={choice}>
          <ArrowUpDown size={14} aria-hidden />
          <span className="text-muted-foreground">Sort</span>
          <select
            className="bg-card font-semibold"
            aria-label="Sort leads by"
            value={sort}
            onChange={(e) => setSort(e.target.value as keyof typeof ordering)}
          >
            <option value="upcoming">Next date</option>
            <option value="latest">Last activity</option>
            <option value="company">Company</option>
            <option value="amount">Value</option>
          </select>
        </label>
        <button
          type="button"
          className="rounded-lg px-2 py-2 text-xs font-medium hover:bg-muted"
          onClick={() => setFolded(allFolded ? [] : shown)}
        >
          {allFolded ? "Expand all" : "Collapse all"}
        </button>
        <span role="status" className="ml-auto text-xs font-medium">
          {status}
        </span>
      </div>
      {shown.map((key) => {
        const members = groups.get(key)!;
        const color = grouping === "stage" ? styles[members[0].stage][1] : "#4777b2";
        const open = !folded.includes(key);
        const editable = members.filter((row) => editableStage(row.stage));
        const count = members.filter((x) => x.review && x.review <= today).length;
        return (
          <section key={key} aria-label={key} className="group/table min-w-0">
            <div className="flex items-center rounded-t-xl transition-colors group-hover/table:bg-teal-500/5 focus-within:bg-teal-500/5">
              {open && (
                <label className="grid size-10 shrink-0 cursor-pointer place-items-center">
                  <SelectionBox
                    label={"Select all editable prospects in " + key}
                    count={editable.filter(isSelected).length}
                    total={editable.length}
                    disabled={busy}
                    onChange={(checked) => toggle(editable, checked)}
                  />
                </label>
              )}
              <h3 className="min-w-0 flex-1">
                <button
                  type="button"
                  aria-expanded={open}
                  className="flex w-full items-center gap-2 rounded-md px-1 py-2 text-left text-sm font-semibold hover:bg-teal-500/10"
                  onClick={() =>
                    setFolded(open ? [...folded, key] : folded.filter((k) => k !== key))
                  }
                >
                  {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
                  {key}
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs tabular-nums">
                    {members.length}
                  </span>
                  {count > 0 && (
                    <span className="ml-auto rounded bg-amber-500/15 px-2 py-1 text-xs text-amber-900 dark:text-amber-200">
                      {count} due for review
                    </span>
                  )}
                </button>
              </h3>
            </div>
            {open && (
              <div
                className="overflow-hidden rounded-xl border border-l-4 bg-card transition-shadow group-hover/table:ring-2 group-hover/table:ring-teal-500/40 focus-within:ring-2 focus-within:ring-teal-500/40"
                style={{ borderLeftColor: color }}
              >
                <div
                  className={cn(
                    layout,
                    "hidden divide-x bg-muted/70 text-center text-xs font-medium text-muted-foreground transition-colors group-hover/table:bg-teal-500/10 lg:grid [&>span]:py-2.5",
                  )}
                >
                  <span className="pl-10 text-left">Company / Contact</span>
                  <span>Stage</span>
                  <span className="pl-3 text-left">Next step / Topic</span>
                  <span>Personal reminder</span>
                  <span>Automatic</span>
                  <span>Activity</span>
                </div>
                {members.map((row) => {
                  const [label, tint] = styles[row.stage];
                  const final = finished(row.stage);
                  const locked = busy || !editableStage(row.stage);
                  const checked = isSelected(row);
                  const show = () => onOpen(row.id);
                  return (
                    <div
                      key={row.id}
                      className={cn(
                        layout,
                        "relative scroll-mb-24 border-t text-sm transition-colors motion-reduce:transition-none",
                        checked
                          ? "bg-teal-100 shadow-[inset_3px_0_0_#0d9488] hover:bg-teal-200/80 dark:bg-teal-900/60 dark:hover:bg-teal-800/70"
                          : "hover:bg-teal-50 focus-within:bg-teal-50 dark:hover:bg-teal-400/10 dark:focus-within:bg-teal-400/10",
                      )}
                    >
                      <div className="flex min-w-0">
                        <label className="grid w-9 shrink-0 cursor-pointer place-items-center sm:w-10">
                          <SelectionBox
                            label={"Select " + row.company}
                            count={Number(checked)}
                            total={1}
                            disabled={locked}
                            onChange={(value) => toggle([row], value)}
                          />
                        </label>
                        <button
                          type="button"
                          id={"prospect-" + row.id}
                          className="flex min-w-0 grow scroll-mt-24 items-center gap-1 py-3 pr-1 text-left hover:text-teal-700 focus-visible:outline-2 focus-visible:-outline-offset-2 sm:gap-2 sm:pr-3 dark:hover:text-teal-200"
                          onClick={show}
                          aria-haspopup="dialog"
                        >
                          <span className="min-w-0 grow">
                            <span className="block truncate font-semibold">{row.company}</span>
                            <span className="mt-1 block truncate text-xs text-muted-foreground">
                              {row.name || row.email}
                            </span>
                          </span>
                          {row.brief && (
                            <BookOpen
                              className="shrink-0 text-teal-700 dark:text-teal-300"
                              size={16}
                              aria-label="Meeting brief"
                            />
                          )}
                          <ChevronRight
                            className="shrink-0 text-muted-foreground"
                            size={15}
                            aria-hidden
                          />
                        </button>
                      </div>
                      <div className="flex items-center border-l p-1.5">
                        <select
                          disabled={locked}
                          aria-label={"Stage for " + row.company}
                          title={label}
                          className="h-10 w-full cursor-pointer rounded-md px-1.5 text-center text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-1 disabled:cursor-default"
                          style={{ backgroundColor: tint }}
                          value={row.stage}
                          onChange={(e) => edit(row, e.target.value as Editable)}
                        >
                          {stages
                            .filter((s) => !["sending", "opted_out"].includes(s) || s === row.stage)
                            .map((s) => (
                              <option className="bg-card text-foreground" value={s} key={s}>
                                {styles[s][0]}
                              </option>
                            ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        className="col-span-2 min-w-0 px-3 pb-2 text-left text-xs leading-relaxed [overflow-wrap:anywhere] lg:col-auto lg:border-l lg:py-2"
                        title={row.nextStep || row.topic}
                        onClick={show}
                      >
                        <span
                          className={cn("line-clamp-2", !row.nextStep && "text-muted-foreground")}
                        >
                          {row.nextStep || row.topic}
                        </span>
                      </button>
                      <label
                        className={cn(
                          "flex min-w-0 items-center justify-center gap-2 p-2 text-xs lg:border-l",
                          row.review &&
                            row.review <= today &&
                            "bg-amber-500/10 text-amber-900 dark:text-amber-200",
                        )}
                      >
                        <span className="text-muted-foreground lg:sr-only">Review</span>
                        {final ? (
                          <span className="text-muted-foreground">Off</span>
                        ) : (
                          <input
                            aria-label={"Personal reminder for " + row.company}
                            type="date"
                            key={row.revision}
                            defaultValue={row.review ?? ""}
                            className="min-h-9 min-w-0 max-w-full rounded-md border border-transparent bg-transparent px-1 hover:border-border focus:border-primary"
                            disabled={locked}
                            onBlur={(e) => {
                              const value = e.target.value || null;
                              if (value !== (row.review ?? null) && e.target.validity.valid) {
                                e.target.value = row.review ?? "";
                                edit(row, row.stage as Editable, value);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              if (e.key === "Escape") {
                                e.currentTarget.value = row.review ?? "";
                                e.currentTarget.blur();
                              }
                            }}
                          />
                        )}
                      </label>
                      <button
                        type="button"
                        aria-label={"Automatic follow-up for " + row.company}
                        onClick={show}
                        className="border-l px-2 py-2 text-center text-xs"
                      >
                        <span className="mr-1 text-muted-foreground lg:hidden">Auto</span>
                        {row.due ? (
                          <time
                            dateTime={row.due}
                            className={cn(
                              "rounded-md bg-sky-500/10 px-2 py-1 font-medium",
                              row.due <= today && "bg-amber-500/20",
                            )}
                          >
                            {date(row.due)}
                          </time>
                        ) : (
                          <span className="text-muted-foreground">Off</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={show}
                        aria-label={
                          row.company +
                          " · " +
                          row.events.length +
                          " messages · " +
                          channels[last(row).channel]
                        }
                        className="col-span-2 flex flex-wrap items-center justify-center gap-2 border-t px-2 py-1.5 text-xs text-muted-foreground lg:col-auto lg:gap-1 lg:border-t-0 lg:border-l"
                      >
                        <MessagesSquare size={14} aria-hidden />
                        {row.events.length}
                        <span className="lg:w-full">{channels[last(row).channel]}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      {selected.length > 0 && (
        <div className="sticky bottom-3 z-[5] mx-auto flex w-fit max-w-full flex-wrap items-center gap-3 rounded-2xl border border-teal-700 bg-[#092332] py-2 pr-2 pl-4 text-sm text-white shadow-xl sm:gap-5">
          <span role="status" className="font-semibold tabular-nums">
            {selected.length} selected
          </span>
          <button
            type="button"
            disabled={busy}
            aria-haspopup="dialog"
            onClick={() => setEditing(selected)}
            className="flex min-h-10 items-center gap-2 rounded-xl bg-teal-200 px-3 text-xs font-bold text-slate-950 hover:bg-teal-100 disabled:opacity-60 sm:text-sm"
          >
            <Pencil size={15} aria-hidden /> Edit selected
          </button>
          <button
            type="button"
            className="rounded-lg p-2 hover:bg-white/15"
            aria-label="Clear selection"
            title="Clear selection"
            onClick={() => setSelection(new Map())}
          >
            <X size={18} aria-hidden />
          </button>
        </div>
      )}
      {editing && (
        <BulkEditor
          rows={editing}
          stages={stageOptions}
          onClose={(saved) => {
            setEditing(null);
            if (saved) setSelection(new Map());
          }}
        />
      )}
    </div>
  );
}
