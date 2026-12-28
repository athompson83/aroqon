"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import {
  AlertCircle,
  ArrowLeft,
  BadgeDollarSign,
  Boxes,
  CheckCheck,
  Forward,
  FolderOpen,
  Inbox,
  KeyRound,
  Search,
  SquarePen,
  Send,
  Shapes,
  Siren,
  Users2,
  MailWarning,
  MailOpen,
} from "lucide-react";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { TooltipProvider } from "@/components/ui/tooltip";
import { brandLabel, brands, matchesBusiness } from "@/lib/mail-brands";
import type { BrandSummaries } from "@/lib/brand-summary";
import type { MailItem } from "@/lib/mail-organize";
import type { MailFetch } from "@/lib/resend";
import { cn } from "@/lib/utils";
import { BusinessSummary } from "./business-summary";
import { MailDisplay } from "./mail-display";
import { MailList } from "./mail-list";
import { Nav } from "./nav";

type Direction = MailItem["direction"];
interface MailProps {
  mails: MailItem[];
  senders: string[];
  summaries: BrandSummaries;
  cursors: MailFetch["cursors"];
}
const folders = [
  {
    key: "inbox",
    title: "Inbox",
    icon: Inbox,
    filter: (m: MailItem) => m.direction === "received" && !m.handled,
  },
  {
    key: "urgent",
    title: "Needs attention",
    icon: Siren,
    filter: (m: MailItem) => m.direction === "received" && !m.handled && m.priority === "urgent",
  },
  {
    key: "sent",
    title: "Sent",
    icon: Send,
    filter: (m: MailItem) => m.direction === "sent" && !m.forwarded,
  },
  {
    key: "failed",
    title: "Delivery issues",
    icon: MailWarning,
    filter: (m: MailItem) =>
      m.direction === "sent" &&
      ["bounced", "complained", "failed", "suppressed", "delivery_delayed"].includes(
        m.deliveryStatus ?? "",
      ),
  },
  { key: "forwarded", title: "Forwarded", icon: Forward, filter: (m: MailItem) => !!m.forwarded },
  { key: "handled", title: "Handled", icon: CheckCheck, filter: (m: MailItem) => m.handled },
  { key: "all", title: "All mail", icon: MailOpen, filter: () => true },
  ...Object.entries({
    Customers: Users2,
    Billing: BadgeDollarSign,
    Alerts: AlertCircle,
    Auth: KeyRound,
    Product: Boxes,
    Other: Shapes,
  }).map(([title, icon]) => ({
    key: title.toLowerCase(),
    title,
    icon,
    filter: (m: MailItem) => m.direction === "received" && m.category === title,
  })),
];

async function historyPage(
  direction: Direction,
  query: { id: string } | { after: string },
  signal?: AbortSignal,
) {
  const response = await fetch(
    "/api/mail-history?" + new URLSearchParams({ direction, ...query }),
    { cache: "no-store", signal },
  );
  if (!response.ok || response.redirected)
    throw new Error(
      response.status === 404
        ? "This email is no longer available."
        : "Could not load mail. Try again.",
    );
  return (await response.json()) as { mails: MailItem[]; more: boolean };
}

export function Mail({ mails, senders, summaries, cursors }: MailProps) {
  const params = useSearchParams();
  const brand = brands.find((b) => b.id === params.get("brand"))?.id ?? "";
  const active = folders.find((f) => f.key === params.get("folder")) ?? folders[0];
  const requested = z.uuid().safeParse(params.get("message")).data;
  const dirtyReply = React.useRef<string | null>(null);
  function canLeave() {
    return (
      !dirtyReply.current ||
      dirtyReply.current !== requested ||
      window.confirm("Leave without saving this reply? Choose Draft & attach files to keep it.")
    );
  }
  const [query, setQuery] = React.useState("");
  const [older, setOlder] = React.useState<MailItem[]>([]);
  const [next, setNext] = React.useState<Partial<MailFetch["cursors"]>>({});
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [collapsed, setCollapsed] = React.useState(false);
  const [attempt, retry] = React.useState(0);

  // Never replace a freshly refreshed message with a stale paginated copy.
  const messages = [...new Map([...older, ...mails].map((m) => [m.id, m])).values()].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const scope = messages.filter((m) => matchesBusiness(m, brand));
  const needle = query.trim().toLowerCase();
  const shown = scope.filter(
    (m) =>
      (active.filter(m) || m.id === requested) &&
      (!needle ||
        [
          m.subject,
          m.from,
          m.fromName,
          ...m.to,
          ...(m.recipients ?? []),
          m.project,
          m.summary,
        ].some((s) => s?.toLowerCase().includes(needle))),
  );
  const selected = shown.find((m) => m.id === requested);
  const missing = requested && !messages.some((m) => m.id === requested);
  const direction: Direction =
    ["sent", "forwarded", "failed"].includes(active.key) || params.get("direction") === "sent"
      ? "sent"
      : "received";

  React.useEffect(() => {
    if (!missing || !requested) return;
    const controller = new AbortController();
    historyPage(direction, { id: requested }, controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) setOlder((items) => [...items, ...page.mails]);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [missing, requested, direction, attempt]);

  function navigate(business: string, folder: string, message?: string, search = "") {
    if (message !== requested && !canLeave()) return;
    if (message !== requested) dirtyReply.current = null;
    const q = new URLSearchParams();
    if (
      message &&
      (folder === "all" || folder === "handled") &&
      messages.find((m) => m.id === message)?.direction === "sent"
    )
      q.set("direction", "sent");
    if (business) q.set("brand", business);
    if (folder !== "inbox" || message) q.set("folder", folder);
    if (message) q.set("message", message);
    setError("");
    setQuery(search);
    window.history.replaceState(null, "", "/mail" + (q.size ? "?" + q : ""));
  }
  function selectFolder(key: string) {
    navigate(brand, key);
  }
  const links = folders.map(({ key, title, icon, filter }) => ({
    key,
    title,
    icon,
    label: String(scope.filter(filter).length || ""),
  }));
  const previous = (dir: Direction) => (next[dir] === undefined ? cursors[dir] : next[dir]);
  async function more(dir: Direction) {
    const after = previous(dir);
    if (!after || busy) return;
    setBusy(true);
    setError("");
    try {
      const page = await historyPage(dir, { after });
      setOlder((items) => [...items, ...page.mails]);
      setNext((n) => ({ ...n, [dir]: page.more ? (page.mails.at(-1)?.id ?? null) : null }));
    } catch {
      setError("Could not load older mail. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const directions: Direction[] =
    active.key === "all" || active.key === "handled" ? ["received", "sent"] : [direction];
  const choices = [{ id: "", label: "All businesses" }, ...brands];

  return (
    <TooltipProvider delayDuration={0}>
      <div className="flex h-full min-h-0 min-w-0 flex-col">
        <header className="flex min-w-0 items-center gap-2 border-b bg-card px-3 py-2">
          <nav
            aria-label="Business mailboxes"
            className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto lg:flex"
          >
            {choices.map((b) => {
              const count = messages.filter(
                (m) => matchesBusiness(m, b.id) && folders[0].filter(m),
              ).length;
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={brand === b.id}
                  onClick={() => navigate(b.id, "inbox")}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-muted",
                    brand === b.id
                      ? "bg-teal-50 text-teal-900 ring-1 ring-inset ring-teal-700/25 dark:bg-teal-950 dark:text-teal-100"
                      : "text-muted-foreground",
                  )}
                >
                  {b.label}
                  {count > 0 && <span className="text-xs tabular-nums opacity-75">{count}</span>}
                </button>
              );
            })}
          </nav>
          <select
            aria-label="Business mailbox"
            className="h-9 min-w-0 flex-1 rounded-md border bg-card px-2 text-sm lg:hidden"
            value={brand}
            onChange={(e) => navigate(e.target.value, "inbox")}
          >
            {choices.map((b) => (
              <option value={b.id} key={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          <Link
            href={"/files" + (brand ? "?brand=" + brand : "")}
            onClick={(event) => {
              if (!canLeave()) event.preventDefault();
            }}
            aria-label="Account files"
            className="flex h-9 shrink-0 items-center gap-2 rounded-md border px-2 text-sm font-medium hover:bg-muted"
          >
            <FolderOpen size={16} />
            <span className="hidden sm:inline">Files</span>
          </Link>
          <Link
            onClick={(event) => {
              if (!canLeave()) event.preventDefault();
            }}
            href={"/mail/compose" + (brand ? "?brand=" + brand : "")}
            className="ml-auto inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-teal-800 px-3 text-sm font-semibold text-white hover:bg-teal-900 dark:bg-teal-200 dark:text-slate-950"
          >
            <SquarePen size={16} aria-hidden />
            <span>
              Compose<span className="max-sm:sr-only"> &amp; drafts</span>
            </span>
          </Link>
        </header>
        <BusinessSummary brand={brand} summaries={summaries} />
        {error && (
          <div className="border-b p-2 text-sm text-bad" role="alert">
            {error}{" "}
            {missing && (
              <button
                className="underline"
                onClick={() => {
                  setError("");
                  retry((i) => i + 1);
                }}
              >
                Retry
              </button>
            )}
          </div>
        )}
        <div className="min-h-0 flex-1">
          <ResizablePanelGroup direction="horizontal" className="items-stretch">
            <ResizablePanel
              defaultSize={16}
              minSize={15}
              maxSize={24}
              collapsible
              collapsedSize={4}
              onCollapse={() => setCollapsed(true)}
              onExpand={() => setCollapsed(false)}
              className="hidden min-w-[50px] xl:block"
            >
              <div className="h-full overflow-auto">
                <Nav
                  isCollapsed={collapsed}
                  active={active.key}
                  onSelect={selectFolder}
                  links={links.slice(0, 7)}
                />
                <div className="border-t" />
                <Nav
                  isCollapsed={collapsed}
                  active={active.key}
                  onSelect={selectFolder}
                  links={links.slice(7)}
                />
              </div>
            </ResizablePanel>
            <ResizableHandle withHandle className="hidden xl:flex" />
            <ResizablePanel
              defaultSize={32}
              minSize={24}
              className={cn("min-w-0 max-md:!flex-auto", selected && "hidden md:block")}
            >
              <section className="flex h-full min-h-0 flex-col">
                <div className="space-y-3 p-3">
                  <div className="flex items-center gap-2">
                    <h1 className="hidden text-lg font-semibold xl:block">{active.title}</h1>
                    <select
                      aria-label="Mail folder"
                      className="h-9 min-w-0 rounded-md border bg-card px-2 text-sm xl:hidden"
                      value={active.key}
                      onChange={(e) => selectFolder(e.target.value)}
                    >
                      {links.map((f) => (
                        <option value={f.key} key={f.key}>
                          {f.title} {f.label}
                        </option>
                      ))}
                    </select>
                    <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">
                      {shown.length} shown
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="search"
                      className="pl-8"
                      aria-label="Search loaded messages"
                      placeholder="Search loaded messages"
                      value={query}
                      onChange={(e) => {
                        if (requested) navigate(brand, active.key, undefined, e.target.value);
                        else setQuery(e.target.value);
                      }}
                    />
                  </div>
                </div>
                <div className="min-h-0 flex-1">
                  <MailList
                    key={brand + active.key}
                    items={shown}
                    selected={requested}
                    onSelect={(id) => navigate(brand, active.key, id, query)}
                  />
                </div>
                {directions.some(previous) && (
                  <div className="flex flex-wrap justify-center gap-3 border-t p-3">
                    {directions.map(
                      (dir) =>
                        previous(dir) && (
                          <button
                            type="button"
                            key={dir}
                            disabled={busy}
                            className="text-xs font-semibold text-primary hover:underline disabled:opacity-50"
                            onClick={() => more(dir)}
                          >
                            {busy
                              ? "Loading…"
                              : "Load older " + (dir === "sent" ? "sent" : "received") + " mail"}
                          </button>
                        ),
                    )}
                  </div>
                )}
              </section>
            </ResizablePanel>
            <ResizableHandle withHandle className="hidden md:flex" />
            <ResizablePanel
              defaultSize={52}
              minSize={30}
              className={cn("min-w-0 max-md:!flex-auto", !selected && "hidden md:block")}
            >
              <div className="flex h-full min-h-0 flex-col">
                <button
                  className="flex items-center gap-2 border-b p-2 text-sm md:hidden"
                  onClick={() => navigate(brand, active.key, undefined, query)}
                >
                  <ArrowLeft size={16} />
                  Back to {active.title}
                </button>
                <div className="min-h-0 flex-1">
                  {selected ? (
                    <MailDisplay
                      key={selected.id}
                      mail={selected}
                      senders={senders}
                      onDirty={(dirty) => {
                        if (dirty) dirtyReply.current = selected.id;
                        else if (dirtyReply.current === selected.id) dirtyReply.current = null;
                      }}
                      onHistory={(address) => navigate(brand, "all", undefined, address)}
                      onTriage={(item) => {
                        setOlder((items) => items.map((m) => (m.id === item.id ? item : m)));
                        if (
                          !active.filter(item) &&
                          new URLSearchParams(window.location.search).get("message") === item.id
                        )
                          navigate(brand, active.key, undefined, query);
                      }}
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 p-5 text-center text-sm text-muted-foreground">
                      <MailOpen className="mb-2 size-7 opacity-60" />
                      <p className="text-base font-medium text-foreground">
                        {brandLabel(brand) ?? "All businesses"} · {active.title}
                      </p>
                      <p>
                        {missing
                          ? error
                            ? "Message unavailable"
                            : "Opening email…"
                          : "Select a message to read it or create a task."}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </div>
    </TooltipProvider>
  );
}
