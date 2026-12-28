"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Eye,
  FileText,
  FolderOpen,
  MailPlus,
  Paperclip,
  RefreshCw,
  Save,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  mailDraft,
  parseRecipients,
  maxAttachmentBytes,
  type MailDraft,
} from "@/lib/compose-schema";
import { acceptFiles, fileHref, listFiles, uploadFile, type LeadFile } from "@/lib/lead-files";
import { brandLabel, brands, brandSender, replySenders, senderBrand } from "@/lib/mail-brands";
import { cn } from "@/lib/utils";

type Lead = { id: string; name: string; email: string };
const endpoint = "/api/mail-drafts";

function blank(from: string, lead?: Lead): MailDraft {
  return {
    id: crypto.randomUUID(),
    from,
    to: lead?.email ?? "",
    subject: "",
    body: "",
    lead: lead?.id ?? "",
    attachments: [],
    updatedAt: "",
  };
}
const message = (err: unknown) =>
  err instanceof Error ? err.message : "Unable to complete this action.";
const bytes = (value: number) =>
  value < 1048576 ? Math.ceil(value / 1024) + " KB" : (value / 1048576).toFixed(1) + " MB";

async function request(action?: "save" | "review" | "send" | "discard", draft?: MailDraft) {
  const response = await fetch(endpoint, {
    cache: "no-store",
    ...(action && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, draft }),
    }),
  });
  if (response.redirected || response.status === 401)
    throw new Error("Sign in to HQ again to continue.");
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "Could not reach HQ Mail. Try again.");
  return data;
}

const selectStyle =
  "w-full min-w-0 truncate rounded-md border border-input bg-card h-10 px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const caption = "mb-1.5 block text-xs font-medium text-muted-foreground";

export default function Compose({ leads }: { leads: Lead[] }) {
  const params = useSearchParams();
  // Only initialize on first open. LiveRefresh replaces server props every 20 s.
  const [start] = useState(() => ({
    id: params.get("draft"),
    brand: params.get("brand") ?? "",
    lead: leads.find((l) => l.id === params.get("lead")),
  }));
  const [filter, setFilter] = useState(start.brand);
  const [senders, setSenders] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<MailDraft[]>([]);
  const [draft, setDraft] = useState<MailDraft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [files, setFiles] = useState<LeadFile[]>([]);
  const [fileError, setFileError] = useState("");
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [picker, setPicker] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folder = draft ? draft.lead || "mail-" + draft.id : "";

  useEffect(() => {
    let current = true;
    request()
      .then((data) => {
        const { senders, drafts } = z
          .object({ senders: z.array(z.email()), drafts: z.array(mailDraft) })
          .parse(data);
        if (!current) return;
        if (!senders.length) throw new Error("No sending addresses are available.");
        setSenders(senders);
        setDrafts(drafts);
        const existing = drafts.find((d) => d.id === start.id);
        if (start.id && !existing)
          setError("That draft is unavailable. Select a saved draft or start a new message.");
        if (existing && start.brand && start.brand !== senderBrand(existing.from))
          setFilter(senderBrand(existing.from));
        setDraft(existing ?? blank(brandSender(start.brand, senders), start.lead));
      })
      .catch((e) => {
        if (current) setError(message(e));
      });
    return () => {
      current = false;
    };
  }, [start]);

  useEffect(() => {
    if (!folder) return;
    let current = true;
    setLoadingFiles(true);
    setFiles([]);
    setFileError("");
    listFiles(folder)
      .then((rows) => {
        if (current) setFiles(rows);
      })
      .catch((e) => {
        if (current) setFileError(message(e));
      })
      .finally(() => {
        if (current) setLoadingFiles(false);
      });
    return () => {
      current = false;
    };
  }, [folder, refresh]);

  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  const attached = draft?.attachments ?? [];
  const selected = files.filter((file) => attached.includes(file.name));
  const total = selected.reduce((sum, file) => sum + file.size, 0);
  const lead = leads.find((l) => l.id === draft?.lead);
  const incomplete = selected.length !== attached.length;

  function edit(change: Partial<MailDraft>) {
    setDraft((prev) => prev && { ...prev, ...change });
    setDirty(true);
    setError("");
    setNotice("");
  }

  function open(next: MailDraft) {
    setDraft(next);
    setError("");
    setNotice("");
    setDirty(false);
    setReview(false);
    setPicker(false);
    const search = new URLSearchParams();
    if (next.updatedAt) search.set("draft", next.id);
    const business = senderBrand(next.from);
    if (business) search.set("brand", business);
    if (filter && business !== filter) setFilter(business);
    window.history.replaceState(null, "", "/mail/compose" + (search.size ? "?" + search : ""));
  }

  function switchDraft(next: MailDraft) {
    if (busy || (dirty && !window.confirm("Leave without saving these changes?"))) return;
    open(next);
    window.scrollTo({ top: 0 });
  }

  function changeLead(id: string) {
    if (
      !draft ||
      (attached.length &&
        !window.confirm("Detach these files and switch folders? The files will remain in storage."))
    )
      return;
    const next = leads.find((l) => l.id === id);
    edit({
      lead: id,
      attachments: [],
      to: !draft.to || draft.to === lead?.email ? (next?.email ?? "") : draft.to,
    });
    setPicker(false);
  }

  function toggle(file: LeadFile) {
    if (attached.includes(file.name))
      edit({ attachments: attached.filter((name) => name !== file.name) });
    else if (attached.length >= 30) setError("Choose at most 30 attachments.");
    else if (total + file.size > maxAttachmentBytes)
      setError("Attachments exceed " + bytes(maxAttachmentBytes) + ".");
    else edit({ attachments: [...attached, file.name] });
  }

  async function upload(incoming: File[]) {
    if (!incoming.length || busy) return;
    if (attached.length + incoming.length > 30) {
      setError("Choose at most 30 attachments.");
      return;
    }
    if (incoming.reduce((sum, file) => sum + file.size, total) > maxAttachmentBytes) {
      setError(
        "Choose smaller files. Attachments can total up to " + bytes(maxAttachmentBytes) + ".",
      );
      return;
    }
    const names = [...attached];
    try {
      setBusy("Uploading…");
      for (const file of incoming) {
        if (files.some((f) => f.name === file.name) || names.includes(file.name)) {
          setPicker(true);
          throw new Error(
            "A file named " +
              file.name +
              " already exists. Select it from the folder or rename the new file.",
          );
        }
        const result = await uploadFile(folder, file, (percent) =>
          setBusy("Uploading " + percent + "%"),
        );
        names.push(result.name);
        setFiles((prev) => [result, ...prev]);
        edit({ attachments: [...names] });
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  }

  async function save(forReview = false) {
    if (!draft || busy) return;
    setError("");
    if (forReview) {
      const recipients = parseRecipients(draft.to);
      if (
        !senders.includes(draft.from) ||
        !recipients.success ||
        !draft.subject.trim() ||
        !draft.body.trim()
      ) {
        setError(
          "Check the sender, recipient addresses, subject and message. Separate addresses with a comma or semicolon.",
        );
        return;
      }
      if (incomplete || total > maxAttachmentBytes) {
        setError("Resolve missing or oversized attachments before continuing.");
        return;
      }
    }
    try {
      let latest = draft;
      if (dirty || !draft.updatedAt) {
        setBusy("Saving…");
        const saved = mailDraft.parse((await request("save", draft)).draft);
        if (saved?.id !== draft.id) throw new Error("Could not verify the saved draft.");
        setDrafts((rows) => [saved, ...rows.filter((row) => row.id !== saved.id)]);
        open(saved);
        latest = saved;
      }
      if (forReview) {
        setBusy("Verifying message and files…");
        if (!(await request("review", latest)).verified)
          throw new Error("Could not verify this draft. Please try again.");
      }
      setReview(forReview);
      if (forReview) window.scrollTo({ top: 0 });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  }

  async function finish(action: "discard" | "send") {
    if (!draft || busy) return;
    if (action === "send") {
      if (!review || dirty || !draft.updatedAt || incomplete) return;
      if (
        !window.confirm(
          `Send “${draft.subject}” from ${draft.from} to ${draft.to} with ${attached.length} attachment(s)?`,
        )
      )
        return;
    }
    if (
      action === "discard" &&
      !window.confirm("Discard this draft? Uploaded files will stay in storage.")
    )
      return;
    try {
      setError("");
      setBusy(action === "send" ? "Sending…" : "Discarding…");
      if (draft.updatedAt) {
        const result = await request(action, draft);
        if (!(action === "send" ? result.sent : result.discarded))
          throw new Error("Could not confirm this action. Check Mail before retrying.");
      }
      setDrafts((rows) => rows.filter((d) => d.id !== draft.id));
      open(blank(draft.from));
      setNotice(action === "send" ? "Message submitted to Resend." : "Draft discarded.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  }

  if (!draft)
    return (
      <div className="hq-page py-8" role="status">
        {error || "Opening HQ Mail…"}
      </div>
    );
  const locked = !!busy;
  const brand = senderBrand(draft.from);
  const accountStorage = draft.lead.startsWith("account:");
  const visibleDrafts = drafts.filter((row) => !filter || senderBrand(row.from) === filter);
  const available = draft.replyId ? replySenders([draft.from], senders) : senders;
  return (
    <div className="hq-page py-4 sm:py-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={brand ? "/mail?brand=" + brand : "/mail"}
          onClick={(e) => {
            if (locked || (dirty && !window.confirm("Leave without saving these changes?")))
              e.preventDefault();
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to Mail
        </Link>
        <Button disabled={locked} onClick={() => switchDraft(blank(draft.from))}>
          <MailPlus />
          New message
        </Button>
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[clamp(15rem,23%,32rem)_minmax(0,1fr)]">
        <aside className="order-last min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm lg:order-first">
          <h2 className="flex items-center justify-between border-b px-4 py-3 text-sm font-semibold">
            Drafts <span className="text-xs text-muted-foreground">{visibleDrafts.length}</span>
          </h2>
          <label className="block p-3">
            <select
              aria-label="Filter drafts by business"
              value={filter}
              className={selectStyle}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All businesses</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          <div className="max-h-[65vh] divide-y overflow-auto">
            {!visibleDrafts.length && (
              <p className="p-4 text-sm text-muted-foreground">Saved drafts will appear here.</p>
            )}
            {visibleDrafts.map((row) => (
              <button
                key={row.id}
                disabled={locked || row.id === draft.id}
                onClick={() => switchDraft(row)}
                aria-current={row.id === draft.id}
                className={cn(
                  "block w-full min-w-0 border-l-[3px] px-4 py-3 text-left text-sm hover:bg-muted",
                  row.id === draft.id ? "border-l-primary bg-primary/5" : "border-l-transparent",
                )}
              >
                <span className="block truncate font-medium">{row.subject || "No subject"}</span>
                <span className="mt-1 block truncate text-xs text-muted-foreground">
                  From {row.from || "unassigned"}
                  <br />
                  To {row.to || "No recipients"}
                </span>
                <span className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  {new Date(row.updatedAt).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                  {row.attachments.length > 0 && (
                    <span className="flex items-center gap-1">
                      <Paperclip className="size-3" />
                      {row.attachments.length}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </aside>
        <section className="min-w-0 rounded-xl border bg-card shadow-sm [overflow-wrap:anywhere] 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_clamp(20rem,29%,36rem)]">
          <div className="col-span-full flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
            <h1 className="text-lg font-semibold tracking-tight">
              {review ? "Review before sending" : draft.replyId ? "Reply" : "Compose email"}
              {brandLabel(brand) && " · " + brandLabel(brand)}
            </h1>
            <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {busy ||
                notice ||
                (dirty ? (
                  "Unsaved changes"
                ) : draft.updatedAt ? (
                  <>
                    <Check className="size-4 text-teal-600" />
                    Draft saved
                  </>
                ) : (
                  "New draft"
                ))}
            </span>
          </div>
          {review ? (
            <div className="min-w-0 space-y-4 p-5 sm:p-6">
              <h2 className="break-words text-xl font-semibold">{draft.subject}</h2>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">From</dt>
                <dd className="break-all">{draft.from}</dd>
                <dt className="text-muted-foreground">To</dt>
                <dd className="break-all">{parseRecipients(draft.to).data?.join(", ")}</dd>
              </dl>
              <p className="max-w-[90ch] whitespace-pre-wrap break-words border-t pt-5 text-sm leading-6">
                {draft.body}
              </p>
            </div>
          ) : (
            <fieldset
              disabled={locked}
              className="grid min-w-0 grid-cols-1 content-start gap-4 p-4 sm:p-6"
            >
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <label className="min-w-0">
                  <span className={caption}>From</span>
                  <select
                    className={selectStyle}
                    value={draft.from}
                    onChange={(e) => {
                      if (accountStorage && e.target.value !== draft.from) {
                        if (
                          attached.length &&
                          !window.confirm(
                            "Changing senders will detach the current account’s files. Continue?",
                          )
                        )
                          return;
                        edit({
                          from: e.target.value,
                          attachments: [],
                          lead: "account:" + e.target.value,
                        });
                        setPicker(false);
                      } else edit({ from: e.target.value });
                    }}
                  >
                    {!senders.includes(draft.from) && (
                      <option value={draft.from}>Choose a sender</option>
                    )}
                    {[...new Set(available.map(senderBrand))].map((id) => (
                      <optgroup key={id} label={brandLabel(id) ?? "Other senders"}>
                        {available
                          .filter((s) => senderBrand(s) === id)
                          .map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  <span className={caption}>Attachment folder</span>
                  <select
                    className={selectStyle}
                    disabled={!!draft.replyId}
                    value={draft.lead}
                    onChange={(e) => changeLead(e.target.value)}
                  >
                    <option value="">No linked lead</option>
                    {senders.includes(draft.from) && (
                      <option value={"account:" + draft.from}>Files · {draft.from}</option>
                    )}
                    {draft.lead && !lead && draft.lead !== "account:" + draft.from && (
                      <option value={draft.lead}>{draft.lead}</option>
                    )}
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="min-w-0">
                <span className={caption}>To</span>
                <Input
                  readOnly={!!draft.replyId}
                  value={draft.to}
                  maxLength={5000}
                  inputMode="email"
                  placeholder="Separate email addresses with commas or semicolons"
                  onChange={(e) => edit({ to: e.target.value })}
                />
              </label>
              <label className="min-w-0">
                <span className={caption}>Subject</span>
                <Input
                  value={draft.subject}
                  maxLength={500}
                  onChange={(e) => edit({ subject: e.target.value })}
                />
              </label>
              <label className="min-w-0">
                <span className={caption}>Message</span>
                <textarea
                  value={draft.body}
                  maxLength={100000}
                  onChange={(e) => edit({ body: e.target.value })}
                  className="block min-h-[clamp(18rem,36dvh,44rem)] w-full resize-y rounded-lg border border-input px-4 py-3 text-base leading-6 shadow-sm [field-sizing:content] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm md:leading-6"
                />
              </label>
            </fieldset>
          )}
          <div className="min-w-0 space-y-3 border-t px-4 py-4 sm:px-6 2xl:border-t-0 2xl:border-l 2xl:bg-muted/30">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto flex flex-wrap items-center gap-2 text-sm font-medium">
                <Paperclip className="size-4" />
                Attachments ({attached.length})
                <span className="text-xs text-muted-foreground">
                  {bytes(total)} / {bytes(maxAttachmentBytes)}
                </span>
              </h2>
              {!review && (
                <>
                  <Button
                    disabled={locked}
                    size="sm"
                    variant="outline"
                    aria-expanded={picker}
                    onClick={() => setPicker(!picker)}
                  >
                    <FolderOpen />
                    {accountStorage ? "Account files" : draft.lead ? "Lead files" : "Draft files"}
                  </Button>
                  <input
                    type="file"
                    ref={fileInput}
                    accept={acceptFiles}
                    hidden
                    multiple
                    onChange={(e) => {
                      const incoming = Array.from(e.currentTarget.files ?? []);
                      e.currentTarget.value = "";
                      void upload(incoming);
                    }}
                  />
                  <Button
                    disabled={locked || loadingFiles}
                    size="sm"
                    variant="outline"
                    onClick={() => fileInput.current?.click()}
                  >
                    <Upload />
                    Upload
                  </Button>
                </>
              )}
            </div>
            {attached.map((name) => {
              const file = selected.find((f) => f.name === name);
              return (
                <div
                  key={name}
                  className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                >
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  {file ? (
                    <a
                      className="min-w-0 flex-1 break-all text-primary hover:underline"
                      href={fileHref(folder, file)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {name}
                    </a>
                  ) : (
                    <span className="min-w-0 flex-1 break-all">{name}</span>
                  )}
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {file ? bytes(file.size) : loadingFiles ? "Checking…" : "Unavailable"}
                  </span>
                  {!review && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={locked}
                      aria-label={"Detach " + name}
                      onClick={() => edit({ attachments: attached.filter((n) => n !== name) })}
                    >
                      <X />
                    </Button>
                  )}
                </div>
              );
            })}
            {(picker || fileError) && !review && (
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  {fileError ||
                    (loadingFiles
                      ? "Loading files…"
                      : files.length
                        ? "Choose files to attach"
                        : "This folder has no files.")}
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={loadingFiles || locked}
                    aria-label="Refresh files"
                    onClick={() => setRefresh((r) => r + 1)}
                  >
                    <RefreshCw />
                  </Button>
                </div>
                <div className="max-h-64 overflow-auto">
                  {files.map((f) => (
                    <label
                      key={f.name}
                      className="flex cursor-pointer items-center gap-3 rounded-md p-2 text-sm hover:bg-muted"
                    >
                      <input
                        type="checkbox"
                        checked={attached.includes(f.name)}
                        disabled={locked}
                        onChange={() => toggle(f)}
                      />
                      <span className="min-w-0 flex-1 break-all">{f.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {bytes(f.size)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {!review && draft.lead && (
              <p className="text-xs text-muted-foreground">
                Uploads stay in this private folder. Only selected files go to recipients.
              </p>
            )}
          </div>
          {error && (
            <p
              className="col-span-full mx-4 mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive sm:mx-6"
              role="alert"
            >
              {error}
            </p>
          )}
          <div className="sticky bottom-0 col-span-full flex flex-wrap items-center justify-end gap-2 rounded-b-xl border-t bg-card px-4 py-3 sm:px-6">
            {review ? (
              <>
                <Button
                  variant="outline"
                  disabled={locked}
                  onClick={() => {
                    setReview(false);
                    setError("");
                    window.scrollTo({ top: 0 });
                  }}
                >
                  <ArrowLeft />
                  Edit draft
                </Button>
                <Button disabled={locked || incomplete} onClick={() => finish("send")}>
                  <Send />
                  Send email
                </Button>
              </>
            ) : (
              <>
                <Button
                  disabled={locked}
                  size="icon"
                  variant="ghost"
                  className="mr-auto"
                  aria-label="Discard draft"
                  title="Discard draft"
                  onClick={() => finish("discard")}
                >
                  <Trash2 />
                </Button>
                <Button
                  variant="outline"
                  disabled={locked || (!dirty && !!draft.updatedAt)}
                  onClick={() => save()}
                >
                  <Save />
                  Save draft
                </Button>
                <Button disabled={locked} onClick={() => save(true)}>
                  <Eye />
                  Review
                  <ChevronRight />
                </Button>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
