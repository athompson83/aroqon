import Link from "next/link";
import { ArrowUpRight, Mail, Phone } from "lucide-react";
import type { Prospect } from "@/lib/outreach";
import { cn } from "@/lib/utils";

type Section = { title: string; points: string[] };

const timestamp = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/New_York",
});

function sections(text: string) {
  const groups: Section[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("## ")) {
      groups.push({ title: line.slice(3).trim(), points: [] });
    } else {
      if (!groups.length) groups.push({ title: "Meeting notes", points: [] });
      groups[groups.length - 1].points.push(line.replace(/^[-*•]\s+/, ""));
    }
  }
  return groups.filter((group) => group.points.length);
}

// Only a whole line containing a standalone HTTPS URL becomes a link.
function source(line: string) {
  if (!/^https:\/\/[^\s<>]+$/i.test(line)) return null;
  try {
    const url = new URL(line);
    return !url.username && !url.password && url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function BriefSection({ group }: { group: Section }) {
  const points = group.points.map((text) => ({ text, link: source(text) }));
  const linksOnly = points.every((point) => point.link);
  return (
    <section
      className={cn("min-w-0 rounded-xl border p-4", linksOnly && "sm:col-span-2 bg-muted/30")}
    >
      <h4 className="mb-3 text-sm font-semibold">{group.title}</h4>
      <ul className={linksOnly ? "grid gap-2 sm:grid-cols-2" : "space-y-2"}>
        {points.map(({ text, link }, index) => (
          <li key={index} className="min-w-0 text-sm leading-relaxed">
            {link ? (
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                title={link.href}
                className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-teal-800 hover:underline focus-visible:outline-2 dark:text-teal-200"
              >
                <span className="truncate">
                  {link.host}
                  {link.pathname === "/" ? "" : link.pathname}
                </span>
                <ArrowUpRight size={14} aria-hidden className="ml-auto shrink-0" />
              </a>
            ) : (
              <div className="flex items-start gap-2">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-teal-500" />
                <span>{text}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ContactDetails({ email, text }: { email: string; text: string }) {
  const plain = text.replace(/https?:\/\/\S+/gi, "");
  const emails = new Set(plain.match(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}\b/gi) ?? []);
  if (email) emails.add(email);
  const phones = new Set(
    plain.match(
      /(?:\+?1[-. ]?)?(?:\(\d{3}\)|\b\d{3})[-. ]?\d{3}[-. ]?\d{4}\b|\+\d(?:[ .-]?\d){7,14}\b/g,
    ) ?? [],
  );
  if (!emails.size && !phones.size) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/20 pt-3 text-xs text-teal-100">
      {[...emails, ...phones].map((contact) => {
        const Icon = emails.has(contact) ? Mail : Phone;
        return (
          <span key={contact} className="flex min-w-0 items-center gap-2">
            <Icon size={14} className="shrink-0" aria-hidden />
            <span className="select-all">{contact}</span>
          </span>
        );
      })}
    </div>
  );
}

const inbound = {
  reply: "Latest reply",
  auto_reply: "Automatic reply",
  bounce: "Delivery failure",
  opt_out: "Opt-out",
};

export function MeetingBrief({ row }: { row: Prospect }) {
  const groups = sections(row.brief ?? "");
  const received = row.events.findLast((event) => Object.hasOwn(inbound, event.kind));
  const latest = row.events.at(-1);
  const messages = received ? [received] : [];
  if (!groups.length && latest && latest !== received) messages.push(latest);
  return (
    <div className="space-y-4 text-sm [overflow-wrap:anywhere]">
      <section className="rounded-xl bg-[#092332] p-4 text-white sm:p-5">
        <h4 className="mb-1 text-xs font-semibold uppercase tracking-[.12em] text-teal-200">
          {row.nextStep ? "Next step" : "Conversation topic"}
        </h4>
        <p className="text-base leading-relaxed font-medium">{row.nextStep || row.topic}</p>
        {row.nextStep && <p className="mt-1 text-sm text-slate-300">{row.topic}</p>}
        <ContactDetails email={row.email} text={[row.brief, received?.body].join("\n")} />
        {row.stage !== "opted_out" && (
          <Link
            href={"/mail/compose?lead=" + encodeURIComponent(row.id)}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-200 px-4 py-2 font-semibold text-slate-950 hover:bg-teal-100"
          >
            <Mail aria-hidden size={16} /> Compose email
          </Link>
        )}
      </section>
      {messages.map((event) => (
        <section key={event.id} className="rounded-xl border bg-muted/30 p-4">
          <header className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <h4 className="font-semibold">
              {event.kind in inbound
                ? inbound[event.kind as keyof typeof inbound]
                : "Latest sent message"}
            </h4>
            <time dateTime={event.at} className="text-xs text-muted-foreground">
              {timestamp.format(new Date(event.at))} ET
            </time>
            {event.link && source(event.link) && (
              <a
                href={event.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 underline underline-offset-2 sm:ml-auto dark:text-teal-200"
              >
                Open thread <ArrowUpRight size={13} aria-hidden />
              </a>
            )}
          </header>
          <blockquote className="border-l-2 border-teal-500 pl-3 leading-relaxed whitespace-pre-wrap">
            {event.body}
          </blockquote>
        </section>
      ))}
      {groups.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {groups.map((group, index) => (
            <BriefSection key={index} group={group} />
          ))}
        </div>
      )}
    </div>
  );
}
