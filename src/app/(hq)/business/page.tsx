import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  ClipboardCheck,
  CircleAlert,
  Coins,
  FolderOpen,
  Handshake,
  LayoutDashboard,
  Mail,
  Smartphone,
  Wallet,
  ChartNoAxesCombined,
} from "lucide-react";
import { Banner } from "@/components/hq/banner";
import { Panel, Stat } from "@/components/hq/ui";
import { isOwner } from "@/lib/auth";
import { readBusiness } from "@/lib/business-storage";
import { loadDashboard } from "@/lib/hq";
import { annualReport, easternDate, filingState, portfolioReading } from "@/lib/business";
import { formatValue } from "@/lib/analytics";
import { BusinessEditor } from "./editor";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Business console | Aroqon HQ",
  robots: { index: false, follow: false },
};

const links = [
  {
    label: "Portfolio overview",
    detail: "Projects, agents, milestones and open issues.",
    href: "/",
    Icon: LayoutDashboard,
  },
  {
    label: "Analytics & revenue",
    detail: "Audience, commercial performance and infrastructure costs.",
    href: "/analytics",
    Icon: BarChart3,
  },
  {
    label: "Apps & distribution",
    detail: "App Store and TestFlight status, builds and follow-ups.",
    href: "/apps",
    Icon: Smartphone,
  },
  {
    label: "Partnerships",
    detail: "Inbound opportunities, leads and outreach.",
    href: "/partnerships",
    Icon: Handshake,
  },
  {
    label: "Affiliate activity",
    detail: "Products, commissions and recorded activity.",
    href: "/affiliates",
    Icon: Coins,
  },
  {
    label: "Tasks & priorities",
    detail: "Owner actions, deadlines and agent follow-ups.",
    href: "/todo",
    Icon: ClipboardCheck,
  },
  {
    label: "Company files",
    detail: "Private documents, receipts and records.",
    href: "/files",
    Icon: FolderOpen,
  },
  {
    label: "Business inbox",
    detail: "Billing, customer mail and correspondence.",
    href: "/mail",
    Icon: Mail,
  },
];

export default async function BusinessPage() {
  if (!(await isOwner())) redirect("/login");
  const now = Date.now();
  const today = easternDate(now);
  const [company, dashboard] = await Promise.all([
    readBusiness().catch(() => null),
    loadDashboard().catch(() => null),
  ]);
  const report = company ? annualReport(company.record, today) : null;
  const active = dashboard?.projects.filter((p) => !["retired", "paused"].includes(p.stage));
  const tasks = dashboard?.tasks.filter(
    (t) => !["done", "dropped"].includes(t.status) && t.owner === "owner",
  );
  const urgent = tasks?.filter((t) => t.priority === "p0" || (t.due_on && t.due_on < today));
  const metrics = [
    { label: "Monthly recurring revenue", key: "mrr", unit: "usd", Icon: Wallet },
    {
      label: "Reported revenue · 30 days",
      key: "revenue_30d",
      unit: "usd",
      Icon: ChartNoAxesCombined,
    },
    { label: "Active subscriptions", key: "active_subscriptions", unit: "count", Icon: Coins },
  ] as const;

  return (
    <div className="hq-page space-y-5 py-4 sm:py-6">
      <Banner>
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold uppercase tracking-[.18em] text-teal-100">
            Owner workspace
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Business console</h1>
          <p className="mt-1 max-w-2xl text-sm text-teal-50/90 sm:text-base">
            Run your company from one place. Formation, readiness, revenue and the work that matters
            next.
          </p>
        </div>
        <a
          href="#company-record"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-semibold hover:bg-white/20"
        >
          <Building2 size={18} aria-hidden /> Manage company record
          <ArrowUpRight size={15} aria-hidden />
        </a>
      </Banner>
      <div className="grid min-w-0 gap-3 md:grid-cols-3">
        <div className="hq-panel rounded-2xl border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Company filing
          </p>
          <p className="mt-2 text-lg font-semibold">
            {company?.record.legalName ?? "Company record unavailable"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {company ? filingState(company.record, today) : "Refresh to retry"}
          </p>
        </div>
        <div className="hq-panel rounded-2xl border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Effective date
          </p>
          <p className="mt-2 text-lg font-semibold tabular-nums">
            {company?.record.effectiveOn || "Not recorded"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">State-confirmed filing record</p>
        </div>
        <div className="hq-panel rounded-2xl border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Next annual report
          </p>
          <p className="mt-2 text-lg font-semibold tabular-nums">
            {report?.due ?? "Not calculated"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {report?.status ?? "Confirm filing and effective date"}
          </p>
        </div>
      </div>
      {!dashboard && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm">
          <CircleAlert size={18} aria-hidden className="text-warn" /> Live HQ metrics are
          temporarily unavailable. Private business records can still load separately.
        </p>
      )}
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {metrics.map(({ label, key, unit, Icon }) => {
          const m = portfolioReading(dashboard?.metrics ?? [], key, unit, now);
          return (
            <Stat
              key={key}
              label={label}
              value={m ? formatValue(m.value, unit) : "Not reported"}
              icon={Icon}
              tone={m?.stale ? "warn" : undefined}
              hint={
                m
                  ? (m.stale ? "Historical · " : "Recorded · ") +
                    new Date(m.asOf).toLocaleDateString("en-US", { timeZone: "America/New_York" }) +
                    " · " +
                    m.source
                  : "No explicit portfolio total"
              }
            />
          );
        })}
        <Stat
          label="Active projects"
          value={active ? String(active.length) : "Unavailable"}
          icon={LayoutDashboard}
          hint="Excludes paused and retired"
        />
        <Stat
          label="My priority actions"
          value={urgent ? String(urgent.length) : "Unavailable"}
          icon={ClipboardCheck}
          tone={urgent?.length ? "warn" : undefined}
          hint="P0 or past due"
        />
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Finance snapshots are reported portfolio readings, not consolidated accounting statements.
        No duplicated per-project totals, estimated profit, missing-value zero fill or live banking
        changes.
      </p>
      <Panel
        title="Business workspaces"
        action={<span className="text-xs">Connected HQ tools</span>}
      >
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {links.map(({ label, detail, href, Icon }) => (
            <Link
              key={href}
              href={href}
              className="group flex min-w-0 items-start gap-3 rounded-xl border bg-background/40 p-4 transition-colors hover:border-primary/50 hover:bg-accent/40 motion-reduce:transition-none"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-primary">
                <Icon size={20} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  {detail}
                </span>
              </span>
              <ArrowUpRight
                className="shrink-0 text-muted-foreground group-hover:text-primary"
                size={16}
                aria-hidden
              />
            </Link>
          ))}
        </div>
      </Panel>
      {urgent && urgent.length > 0 && (
        <Panel
          title="My most urgent tasks"
          action={
            <Link href="/todo" className="font-medium text-primary hover:underline">
              Open to-do board
            </Link>
          }
        >
          <ul className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[...urgent]
              .sort(
                (a, b) =>
                  a.priority.localeCompare(b.priority) ||
                  (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999"),
              )
              .slice(0, 6)
              .map((t) => (
                <li className="rounded-xl border bg-background/50 p-3" key={t.id}>
                  <p className="text-sm font-semibold [overflow-wrap:anywhere]">{t.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.priority.toUpperCase()} · {t.status}
                    {t.due_on && " · Due " + t.due_on}
                  </p>
                </li>
              ))}
          </ul>
        </Panel>
      )}
      {company ? (
        <BusinessEditor initial={company} today={today} />
      ) : (
        <Panel title="Private company records">
          <p role="alert" className="text-sm text-muted-foreground">
            Could not safely load company records. Refresh before editing; no blank replacement
            record will be created. Existing business workspaces remain available.
          </p>
        </Panel>
      )}
    </div>
  );
}
