"use client";

import { useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Download,
  ExternalLink,
  ListFilter,
  MessageSquare,
  Search,
  Smartphone,
  X,
} from "lucide-react";
import {
  attention,
  remaining,
  stageOf,
  stages,
  type Stage,
  type Reading,
} from "@/lib/app-portfolio";
import type { Task } from "@/lib/hq-types";
import { FollowUps } from "./follow-ups";
import { Update } from "./update";
import styles from "./portfolio.module.css";

type Tasks = Pick<Task, "id" | "title" | "status" | "due_on" | "priority">[] | null;
type Props = { apps: Reading[]; now: number; tasks: Tasks };
const apple = "https://appstoreconnect.apple.com";
const dates = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const format = (n: number | null) => (n === null ? "—" : n.toLocaleString("en-US"));
const badge = (s: Stage) => {
  switch (s) {
    case "App Review":
      return styles.review;
    case "Distribution":
      return styles.release;
    case "Needs attention":
      return styles.warning;
    default:
      return styles.preparing;
  }
};

function urls(app: Reading) {
  const root = apple + "/apps/" + app.id;
  const test = apple + "/teams/" + app.team + "/apps/" + app.id + "/testflight";
  return {
    TestFlight: test,
    Distribution: root + "/distribution",
    "App Review": root + "/distribution/reviewsubmissions",
    Analytics: root + "/analytics",
    Testers: test + "/testers",
    Crashes: test + "/crashes",
    Screenshots: test + "/screenshots",
  };
}

function Identity({ app }: { app: Reading }) {
  const words = app.name.split(/\s+/);
  const letters = (words[0][0] + (words[1]?.[0] ?? "")).toUpperCase();
  const colors = ["#165c9d", "#09685e", "#5740a1", "#994524", "#9d315b", "#38558d"];
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden
        className={styles.icon}
        style={{ backgroundColor: colors[Number(app.id) % colors.length] }}
      >
        {letters}
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold leading-tight tracking-tight [overflow-wrap:anywhere]">
          {app.name}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          iOS {app.version} ·{" "}
          {app.selected ? "Store build " + app.selected : "No store build selected"}
        </p>
      </div>
    </div>
  );
}

function Expiry({ app, now }: { app: Reading; now: number }) {
  const days = remaining(app, app.builds[0], now);
  return (
    <span
      className={
        "inline-flex items-center gap-1 text-xs " +
        (days !== null && days <= 14 ? styles.caution : "text-muted-foreground")
      }
    >
      <Clock3 size={13} aria-hidden />
      {days === null
        ? "Expiry unknown"
        : days === 0
          ? "Check expiry"
          : days + (days === 1 ? " day left" : " days left")}
    </span>
  );
}

const fields = [
  ["invites", "Invites"],
  ["installs", "Installs"],
  ["sessions", "Sessions · 7d"],
  ["crashes", "Crashes"],
  ["feedback", "Feedback"],
] as const;

function Card({
  app,
  now,
  tasks,
  open,
}: {
  app: Reading;
  now: number;
  tasks: Tasks;
  open: () => void;
}) {
  const b = app.builds[0];
  const tip = attention(app, now);
  const links = urls(app);
  const stage = stageOf(app.state);
  return (
    <article className={styles.card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Identity app={app} />
        <span className={styles.status + " " + badge(stage)}>{app.state}</span>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-1 border-t pt-3">
        <a className={styles.textLink} href={links.TestFlight} target="_blank" rel="noreferrer">
          TestFlight · Build {b.number} <ArrowUpRight size={14} aria-hidden />
        </a>
        <Expiry app={app} now={now} />
      </div>
      <dl className={styles.numbers}>
        {fields.map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd className={b[key] === null ? "text-muted-foreground" : ""}>{format(b[key])}</dd>
          </div>
        ))}
      </dl>
      <p className={"mb-4 flex items-start gap-2 text-sm " + (tip.urgent ? styles.caution : "")}>
        <ClipboardCheck aria-hidden size={16} className="mt-0.5 shrink-0" />
        {tip.text}
      </p>
      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <time dateTime={app.observedAt}>{dates.format(new Date(app.observedAt))} ET</time>
          {!!tasks?.length && (
            <span className="flex items-center gap-1">
              <MessageSquare size={13} aria-hidden />
              {tasks.length} open
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={open}
          aria-label={"Manage " + app.name}
          className={styles.manage}
        >
          Manage <ChevronRight size={15} aria-hidden />
        </button>
      </footer>
    </article>
  );
}

function Detail({ app, now, tasks }: { app: Reading; now: number; tasks: Tasks }) {
  const s = app.store;
  const tip = attention(app, now);
  return (
    <div className="space-y-6 p-5 sm:p-7">
      <div className="pr-10" id="detail-title">
        <Identity app={app} />
      </div>
      <div className="space-y-2 text-sm">
        <span className={styles.status + " " + badge(stageOf(app.state))}>{app.state}</span>
        <p>{tip.text}</p>
        <p className="text-xs text-muted-foreground">
          Apple ID {app.id} · Checked {dates.format(new Date(app.observedAt))} ET
        </p>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Manage in App Store Connect">
        {Object.entries(urls(app)).map(([label, url]) => (
          <a className={styles.appleLink} key={label} href={url} target="_blank" rel="noreferrer">
            {label} <ArrowUpRight size={13} aria-hidden />
          </a>
        ))}
      </nav>
      <section className="space-y-3">
        <h3 className="font-semibold">Recent TestFlight builds</h3>
        <div
          className="overflow-x-auto rounded-lg border"
          tabIndex={0}
          role="region"
          aria-label="Build history"
        >
          <table className={styles.history}>
            <thead>
              <tr>
                <th>Build</th>
                <th>Beta status</th>
                <th>Group</th>
                {fields.map(([key, label]) => (
                  <th key={key}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {app.builds.map((b) => {
                const days = remaining(app, b, now);
                return (
                  <tr key={b.version + "/" + b.number}>
                    <th scope="row">
                      {b.number}
                      <small>v{b.version}</small>
                    </th>
                    <td>
                      {b.status}
                      <small>
                        {days === null
                          ? "Expiry unknown"
                          : days === 0
                            ? "Check expiry"
                            : days + "d left"}
                      </small>
                    </td>
                    <td>{b.group ? "Yes" : "—"}</td>
                    {fields.map(([key]) => (
                      <td
                        key={key}
                        className={key === "crashes" && b.crashes ? styles.caution : ""}
                      >
                        {format(b[key])}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Installs count devices. Sessions cover the previous seven days. The same tester can appear
          on multiple builds. A dash means no reading. Days left are estimates from Apple’s
          countdown.
        </p>
      </section>
      <section className="border-t pt-4">
        <h3 className="font-semibold">App Store performance</h3>
        {!s ? (
          <p className="mt-1 text-sm text-muted-foreground">
            No App Analytics figures available in this reading.
          </p>
        ) : (
          <>
            <p className="mt-1 text-xs text-muted-foreground">Seven days ending {s.end}</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Downloads", format(s.downloads)],
                [
                  "Proceeds · USD",
                  s.proceedsUSD === null
                    ? "—"
                    : s.proceedsUSD.toLocaleString("en-US", { style: "currency", currency: "USD" }),
                ],
                ["Active devices", format(s.activeDevices)],
                ["Crashes", format(s.crashes)],
              ].map(([key, value]) => (
                <div key={key}>
                  <dt className="text-xs text-muted-foreground">{key}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </section>
      <div className="border-t pt-4">
        <FollowUps id={app.id} name={app.name} tasks={tasks} />
      </div>
    </div>
  );
}

export function Portfolio({ apps, now, tasks }: Props) {
  const [filter, setFilter] = useState<Stage>("All apps");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState("");
  const detail = useRef<HTMLDialogElement>(null);
  const update = useRef<HTMLDialogElement>(null);
  const selected = apps.find((app) => app.id === chosen);
  const matches = (app: Reading, key: Stage) =>
    key === "All apps" ||
    (key === "Needs attention" ? attention(app, now).urgent : stageOf(app.state) === key);
  const displayed = apps
    .filter(
      (app) =>
        matches(app, filter) &&
        (app.name + " " + app.id).toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(attention(b, now).urgent) - Number(attention(a, now).urgent) ||
        a.name.localeCompare(b.name, "en"),
    );
  const forApp = (id: string) =>
    tasks?.filter((t) => t.title.startsWith("[App " + id + "] ")) ?? null;

  return (
    <div className={styles.shell}>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold tracking-widest text-primary">
            OPERATIONS CENTER / APPLICATIONS
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Apps</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            iOS apps distributed through TestFlight · App Store Connect snapshots
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className={styles.appleLink} href={apple + "/apps"} target="_blank" rel="noreferrer">
            App Store Connect <ExternalLink size={14} aria-hidden />
          </a>
          <button
            type="button"
            className={styles.action}
            onClick={() => update.current?.showModal()}
          >
            <Download size={15} aria-hidden /> Update data
          </button>
        </div>
      </header>
      <nav className={styles.filters} aria-label="Filter apps by release stage">
        {stages.map((stage) => (
          <button
            type="button"
            key={stage}
            aria-pressed={filter === stage}
            onClick={() => setFilter(stage)}
          >
            <span>{stage}</span>
            <strong>{apps.filter((app) => matches(app, stage)).length}</strong>
          </button>
        ))}
      </nav>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <Smartphone size={17} aria-hidden />
          <strong className="font-semibold">Latest builds</strong>
          <span className="text-xs text-muted-foreground">— means unreported</span>
        </div>
        <label className="flex h-9 w-full items-center gap-2 rounded-lg border bg-card px-3 text-muted-foreground sm:w-64">
          <Search size={16} aria-hidden />
          <input
            type="search"
            aria-label="Find an app"
            className="w-full min-w-0 bg-transparent text-sm text-foreground outline-none"
            placeholder="Find by name or Apple ID"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className={styles.grid}>
        {displayed.map((app) => (
          <Card
            key={app.id}
            app={app}
            now={now}
            tasks={forApp(app.id)}
            open={() => {
              setChosen(app.id);
              detail.current?.showModal();
            }}
          />
        ))}
      </div>
      {!displayed.length && (
        <div className="rounded-xl border bg-card p-10 text-center text-sm" role="status">
          <ListFilter size={24} className="mx-auto mb-3 text-muted-foreground" aria-hidden />
          {apps.length ? (
            <>
              <p>No apps match this view.</p>
              <button
                className={styles.textLink + " mt-3"}
                type="button"
                onClick={() => {
                  setFilter("All apps");
                  setQuery("");
                }}
              >
                Show all apps
              </button>
            </>
          ) : (
            <p>Use Update data to add the first verified TestFlight reading.</p>
          )}
        </div>
      )}
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Each card shows one TestFlight build. Open Manage for earlier builds, store metrics and
        follow-ups. Distribution status alone does not confirm storefront availability.
      </p>
      <dialog
        className={styles.dialog}
        ref={detail}
        aria-labelledby="detail-title"
        onClose={() => setChosen("")}
      >
        <button
          className={styles.close}
          type="button"
          aria-label="Close app details"
          onClick={() => detail.current?.close()}
        >
          <X size={18} />
        </button>
        {selected && <Detail app={selected} now={now} tasks={forApp(selected.id)} />}
      </dialog>
      <dialog className={styles.dialog} ref={update} aria-labelledby="update-title">
        <Update apps={apps} close={() => update.current?.close()} />
      </dialog>
    </div>
  );
}
