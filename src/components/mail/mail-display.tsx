"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MailTask } from "./mail-task";
import { MailAttachments } from "./mail-attachments";
import { replySenders } from "@/lib/mail-brands";
import { mailDraft } from "@/lib/compose-schema";
import { format } from "date-fns";
import { CheckCheck, Undo2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { mailBodyAction, replyAction, triageAction } from "@/lib/actions";
import { linkify, withLinkTargets } from "@/lib/linkify";
import { CATEGORIES, addressOf, type MailItem } from "@/lib/mail-organize";
import type { MailBody } from "@/lib/resend";

interface MailDisplayProps {
  mail: MailItem | null;
  senders: string[];
  onDirty: (dirty: boolean) => void;
  onHistory: (address: string) => void;
  onTriage: (item: MailItem) => void;
}

export function MailDisplay({ mail, senders, onTriage, onDirty, onHistory }: MailDisplayProps) {
  const [body, setBody] = useState<{ id: string; result: MailBody | string } | null>(null);
  const router = useRouter();
  const [selectedFrom, setFrom] = useState("");
  const [requestId, setRequestId] = useState("");
  const [reply, setReply] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!reply) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [reply]);

  // Keyed on the id, not the object: HQ refreshes itself every 20 seconds and
  // hands down a fresh object each time, which must not re-download the body.
  const mailId = mail?.id;
  const direction = mail?.direction;
  useEffect(() => {
    if (!mailId || !direction) return;
    let live = true;
    mailBodyAction({ id: mailId, direction }).then((r) => {
      if (live) setBody({ id: mailId, result: r.ok ? r.data : r.error });
    });
    return () => {
      live = false;
    };
  }, [mailId, direction]);

  if (!mail) {
    return <div className="p-8 text-center text-muted-foreground">No message selected</div>;
  }

  const loaded = body?.id === mail.id ? body.result : null;
  const allowed = replySenders(mail.recipients ?? mail.to, senders);
  const replyFrom = allowed.includes(selectedFrom) ? selectedFrom : allowed[0];
  const replyTo =
    mail.direction === "received" && loaded && typeof loaded === "object"
      ? addressOf(loaded.replyTo?.[0] || mail.from)
      : "";

  function draftReply() {
    if (!mail || !replyFrom || !replyTo) return;
    const id = crypto.randomUUID();
    const draft = {
      id,
      replyId: mail.id,
      from: replyFrom,
      to: replyTo,
      subject: (/^re:/i.test(mail.subject) ? mail.subject : "Re: " + mail.subject).slice(0, 500),
      body: reply,
      lead: "",
      attachments: [],
      updatedAt: "",
    };
    startTransition(async () => {
      try {
        const result = await fetch("/api/mail-drafts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "save", draft }),
        });
        if (!result.ok || mailDraft.parse((await result.json()).draft).id !== id) throw new Error();
        onDirty(false);
        if (new URLSearchParams(window.location.search).get("message") === mail.id)
          router.push("/mail/compose?draft=" + id);
      } catch {
        setNotice("Could not confirm the saved reply. Check Drafts before trying again.");
      }
    });
  }

  function triage(change: { category?: string; handled?: boolean }) {
    if (!mail) return;
    startTransition(async () => {
      const r = await triageAction({
        email_id: mail.id,
        direction: mail.direction,
        category: change.category ?? mail.category,
        priority: mail.priority,
        handled: change.handled ?? mail.handled,
      });
      if (r.ok) onTriage({ ...mail, ...change, triaged: true });
      else setNotice(r.error);
    });
  }

  function send() {
    if (!mail || !replyFrom || !replyTo) return;
    startTransition(async () => {
      const r = await replyAction({
        from: replyFrom,
        to: replyTo,
        subject: mail.subject,
        text: reply,
        id: mail.id,
        requestId,
      });
      if (r.ok) {
        onDirty(false);
        setReply("");
        setRequestId("");
        setNotice("Reply sent.");
        triage({ handled: true });
      } else setNotice(r.error);
    });
  }

  return (
    <div className="@container/reader flex h-full min-w-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 p-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              disabled={pending}
              onClick={() => triage({ handled: !mail.handled })}
            >
              {mail.handled ? <Undo2 className="h-4 w-4" /> : <CheckCheck className="h-4 w-4" />}
              <span className="sr-only">{mail.handled ? "Mark not handled" : "Mark handled"}</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{mail.handled ? "Mark not handled" : "Mark handled"}</TooltipContent>
        </Tooltip>
        <Separator orientation="vertical" className="mx-1 h-6" />
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          File under
          <select
            className="h-8 rounded-md border bg-background px-2 text-sm text-foreground"
            value={mail.category}
            disabled={pending}
            onChange={(e) => triage({ category: e.target.value })}
          >
            {[...new Set([...CATEGORIES, mail.category])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {notice && <span className="ml-auto text-xs text-muted-foreground">{notice}</span>}
      </div>
      <Separator />
      {/* Size the reply column against the draggable pane, not the viewport.
          With no reply form the implicit second column disappears. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto @min-[60rem]/reader:grid @min-[60rem]/reader:grid-cols-[minmax(0,1fr)] @min-[60rem]/reader:grid-rows-[auto_auto_auto_minmax(9rem,1fr)] @min-[60rem]/reader:auto-cols-[clamp(20rem,34cqi,40rem)]">
        <div className="flex flex-wrap items-start gap-2 p-4 pb-2 [overflow-wrap:anywhere]">
          <div className="grid gap-1 text-sm">
            <div className="font-semibold">{mail.fromName}</div>
            <div className="text-xs">{mail.subject}</div>
            <div className="text-xs">
              <span className="font-medium">From:</span> {mail.from}
            </div>
            <div className="text-xs">
              <span className="font-medium">To:</span> {mail.to.join(", ")}
            </div>
            {!mail.forwarded && (mail.direction === "received" || mail.to.length === 1) && (
              <button
                type="button"
                disabled={pending}
                className="w-fit text-xs font-medium text-teal-700 hover:underline dark:text-teal-300"
                onClick={() => onHistory(mail.direction === "received" ? mail.from : mail.to[0])}
              >
                Find mail with this contact
              </button>
            )}
            {mail.deliveryStatus && (
              <span className="text-xs font-medium">
                {mail.forwarded ? "Forwarding" : "Delivery"} · {mail.deliveryStatus}
              </span>
            )}
            {mail.action && (
              <div className="text-xs">
                <span className="font-medium">Co-Founder:</span> {mail.action}
              </div>
            )}
          </div>
          <div className="ml-auto text-xs text-muted-foreground">
            {format(new Date(mail.date), "PPpp")}
          </div>
        </div>
        <MailTask mail={mail} />
        <Separator />
        <div className="min-h-36 flex-1 overflow-auto p-4 text-sm [overflow-wrap:anywhere]">
          <MailAttachments id={mail.id} direction={mail.direction} />
          {loaded === null ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : typeof loaded === "string" ? (
            <p className="text-bad">Could not load this email: {loaded}</p>
          ) : loaded.text ? (
            <div className="max-w-[90ch] whitespace-pre-wrap break-words leading-relaxed">
              {linkify(loaded.text).map((seg, i) =>
                seg.kind === "link" ? (
                  <a
                    key={i}
                    href={seg.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline underline-offset-2 hover:opacity-80"
                  >
                    {seg.text}
                  </a>
                ) : (
                  seg.text
                ),
              )}
            </div>
          ) : loaded.html ? (
            // No scripts, no same-origin: the email cannot reach HQ's cookies.
            // Popups are allowed so its links open in a new tab.
            <iframe
              title="Email body"
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              referrerPolicy="no-referrer"
              srcDoc={withLinkTargets(loaded.html)}
              className="h-full min-h-[400px] w-full rounded-md border bg-white [color-scheme:light]"
            />
          ) : (
            <p className="text-muted-foreground">This email has no body.</p>
          )}
        </div>
        {mail.direction === "received" && replyFrom && replyTo && (
          <>
            <Separator className="mt-auto @min-[60rem]/reader:hidden" />
            <form
              className="grid min-w-0 grid-cols-1 gap-2 p-3 @min-[60rem]/reader:col-start-2 @min-[60rem]/reader:row-start-1 @min-[60rem]/reader:row-end-5 @min-[60rem]/reader:grid-rows-[auto_minmax(9rem,1fr)_auto] @min-[60rem]/reader:border-l @min-[60rem]/reader:bg-muted/30 @min-[60rem]/reader:p-4"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <label className="flex min-w-0 items-center gap-2">
                  From
                  <select
                    value={replyFrom}
                    disabled={pending}
                    className="h-8 min-w-0 rounded-md border bg-card px-1"
                    onChange={(e) => {
                      setFrom(e.target.value);
                      setRequestId(crypto.randomUUID());
                    }}
                  >
                    {allowed.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <span className="break-all">To {replyTo}</span>
              </div>
              <Textarea
                className="p-2 @min-[60rem]/reader:h-full @min-[60rem]/reader:resize-none @min-[60rem]/reader:bg-card"
                disabled={pending}
                maxLength={20000}
                placeholder={`Reply to ${replyTo} as ${replyFrom}…`}
                value={reply}
                onChange={(e) => {
                  onDirty(Boolean(e.target.value));
                  setReply(e.target.value);
                  setRequestId(crypto.randomUUID());
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={draftReply}
                >
                  Draft &amp; attach files
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="ml-auto"
                  disabled={pending || !reply.trim()}
                >
                  Send reply
                </Button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
