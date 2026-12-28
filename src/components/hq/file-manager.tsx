"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
  ArrowUpRight,
  Download,
  FileText,
  Folder,
  FolderOpen,
  Mail,
  RefreshCw,
  Search,
  Upload,
  Video,
  ImageIcon,
  Archive,
  FolderInput,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brands, brandLabel, brandSender, replySenders } from "@/lib/mail-brands";
import { FolderBrowser } from "./folder-browser";
import { organizedFiles } from "@/lib/file-classification";
import { folderView, uploadName } from "@/lib/file-folders";
import { filename, prefix, fileType } from "@/lib/lead-file-schema";
import { acceptFiles, uploadFile, fileHref } from "@/lib/lead-files";
import { cn } from "@/lib/utils";
import {
  accountFile,
  folderPath,
  createFolder,
  type FileChange,
  catalog,
  fileBusiness,
  fileLocation,
  mailCatalog,
  mailLocation,
  fileChanges,
  type AccountFile,
} from "@/lib/account-files";

const style =
  "min-w-0 h-9 truncate rounded-md border border-input bg-card px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring";
const sentCatalog = z.object({
  files: z.array(accountFile),
  more: z.boolean(),
  checked: z.number(),
});
const labels: Record<string, string> = {
  received: "Received",
  sent: "Sent",
  lead: "Lead",
  inquiry: "Inquiry",
  draft: "Draft",
  upload: "Upload",
};
const groups = [
  { id: "", label: "All files" },
  ...brands,
  { id: "other", label: "Other accounts" },
  { id: "review", label: "Needs review" },
];
const bytes = (n: number) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? Math.ceil(n / 1024) + " KB"
      : (n / 1048576).toFixed(1) + " MB";
const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Could not complete this action.";
const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "America/New_York",
});
const savedOrganization = catalog.pick({ revision: true, overrides: true, folders: true });
const accountEndpoint = "/api/account-files";
async function read(url: string, init?: RequestInit) {
  const res = await fetch(url, { cache: "no-store", ...init });
  if (res.redirected || res.status === 401) throw new Error("Sign in to HQ again.");
  const result = await res.json().catch(() => null);
  if (!res.ok) throw new Error(result?.error || "HQ could not access this source.");
  return result;
}
function post(url: string, data: unknown) {
  return read(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}
function fileLinks(file: AccountFile) {
  const store = fileLocation(file.id);
  if (store) {
    const type = fileType(store.name);
    const item = { ...file, id: store.name, type, name: store.name };
    return {
      download: fileHref(store.lead, item, true),
      preview: /^(image\/|video\/|application\/pdf)/.test(type) ? fileHref(store.lead, item) : null,
      source: null,
      type,
    };
  }
  const mail = mailLocation(file.id)!;
  return {
    download:
      "/api/mail-attachments?" +
      new URLSearchParams({ direction: mail.direction, id: mail.message, file: mail.file }),
    preview: null,
    source:
      "/mail?message=" +
      mail.message +
      "&folder=" +
      (mail.direction === "received" ? "inbox" : "sent"),
    type: fileType(file.name),
  };
}

export function FileManager({ senders }: { senders: string[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const [brand, setBrand] = useState(groups.find((g) => g.id === params.get("brand"))?.id ?? "");
  const [account, setAccount] = useState(() => {
    const a = z.email().safeParse(params.get("account")).data;
    return a && (!brand || fileBusiness(a) === brand) ? a : "";
  });
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState(folderPath.safeParse(params.get("folder")).data ?? "");
  const [flat, setFlat] = useState(false);
  const [toRoot, setToRoot] = useState(false);
  const [source, setSource] = useState("");
  const [sort, setSort] = useState("new");
  const [data, setData] = useState<z.infer<typeof catalog> | null>(null);
  const [received, setReceived] = useState<AccountFile[]>([]);
  const [sent, setSent] = useState<AccountFile[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [sync, setSync] = useState("");
  const [issue, setIssue] = useState("");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState("");
  const [selected, select] = useState<string[]>([]);
  const [target, setTarget] = useState("");
  const [destination, setDestination] = useState("");
  const [newName, setNewName] = useState("");
  const [uploadTo, setUploadTo] = useState(
    senders.includes(account) ? account : brand ? brandSender(brand, senders) : "",
  );
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Load the storage catalog independently. A throttled mail provider must
  // never prevent access to an uploaded proposal or an existing lead file.
  useEffect(() => {
    const control = new AbortController();
    const signal = control.signal;
    read(accountEndpoint, { signal })
      .then((raw) => {
        if (!signal.aborted) {
          setData(catalog.parse(raw));
          setReady(true);
        }
      })
      .catch(() => {
        if (!signal.aborted) {
          setReady(false);
          setError("Private storage could not be refreshed. Try Refresh.");
        }
      });
    return () => control.abort();
  }, [reload]);
  useEffect(() => {
    const control = new AbortController();
    const signal = control.signal;
    const request = async (url: string, method = "GET") => {
      for (let i = 0; i < 5; i++) {
        const response = await fetch(url, { method, signal, cache: "no-store" });
        if (response.ok && !response.redirected) return await response.json();
        if (![429, 409].includes(response.status)) break;
        await new Promise((resolve) => setTimeout(resolve, 1500 * (i + 1)));
      }
      throw new Error();
    };
    async function index() {
      const errors: string[] = [];
      try {
        const saved = sentCatalog.parse(await request("/api/sent-file-index"));
        if (!signal.aborted) setSent(saved.files);
      } catch {
        /* The first scan can still populate the index. */
      }
      if (paused || signal.aborted) return;
      try {
        let cursor: string | null = null;
        let inbox: AccountFile[] = [];
        do {
          setSync("Checking received files…");
          const part: z.infer<typeof mailCatalog> = mailCatalog.parse(
            await request("/api/file-mail?direction=received" + (cursor ? "&after=" + cursor : "")),
          );
          if (signal.aborted) return;
          inbox = inbox.concat(part.files);
          setReceived(inbox);
          cursor = part.next;
          if (cursor) await new Promise((resolve) => setTimeout(resolve, 650));
        } while (cursor && !signal.aborted);
      } catch {
        errors.push("received files");
      }
      if (signal.aborted) return;
      try {
        setSync("Checking sent files…");
        for (;;) {
          const page = sentCatalog.parse(await request("/api/sent-file-index", "POST"));
          if (signal.aborted) return;
          setSent(page.files);
          if (!page.more) break;
          setSync("Checking older sent files…");
          await new Promise((resolve) => setTimeout(resolve, 650));
        }
      } catch {
        errors.push("sent files");
      }
      if (!signal.aborted) {
        setSync("");
        setIssue(
          errors.length
            ? "Some " + errors.join(" and ") + " could not be indexed. Refresh to retry."
            : "",
        );
      }
    }
    void index();
    return () => control.abort();
  }, [reload, paused]);

  const files = organizedFiles(
    [...(data?.files ?? []), ...received, ...sent],
    data?.overrides ?? [],
  );
  const allEntries = data?.folders ?? [];
  const accounts = [
    ...new Set([
      ...senders,
      ...files.map((f) => f.account).filter(Boolean),
      ...allEntries.map((e) => e.account),
    ]),
  ];
  const entries = [
    ...allEntries,
    ...senders
      .filter((address) =>
        ["rise", "proficiencyai", "axtevi", "certivo"].includes(fileBusiness(address)),
      )
      .flatMap((address) =>
        ["Billing/Invoices", "Billing/Receipts", "Support/Documents", "Uploads/Documents"].map(
          (path) => ({ account: address, path }),
        ),
      ),
  ];
  const tree = folderView(files, entries, brand, account, folder);
  const search = query.trim().toLowerCase();
  const filtering = !!(search || source);
  const browse = !filtering && !flat;
  const recent =
    browse && !folder && tree.children.length > 0 && !tree.direct.length && tree.within.length > 0;
  const baseRows = browse && !recent ? tree.direct : tree.within;
  const rows = baseRows.filter(
    (f) =>
      (!source || f.source === source) &&
      [f.name, f.context, f.folder, f.account, brandLabel(fileBusiness(f.account)) ?? ""].some(
        (s) => s.toLowerCase().includes(search),
      ),
  );
  if (recent) rows.splice(5);
  const folders = tree.paths;
  const destinations =
    target && target !== "review" ? folderView(files, entries, "", target, "").paths : folders;
  const folderTitle = groups.find((g) => g.id === brand)?.label ?? "All files";
  const uploadHere =
    !!folder &&
    !!uploadTo &&
    (!brand || brand === fileBusiness(uploadTo)) &&
    (!account || account === uploadTo);
  const displayPath = (value: string) => value.split("/").join(" / ");
  if (sort === "name") rows.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "size") rows.sort((a, b) => b.size - a.size);
  if (sort === "account") rows.sort((a, b) => a.account.localeCompare(b.account));
  const chosen = files.filter((f) => selected.includes(f.id));
  const selectable = rows.slice(0, 100);
  function clear() {
    select([]);
    setDestination("");
    setToRoot(false);
    setNewName("");
    setTarget("");
  }
  function choose(newIds: string[]) {
    if (newIds.length > 100) {
      setError("Select up to 100 files at a time.");
      return;
    }
    const items = files.filter((f) => newIds.includes(f.id));
    select(newIds);
    setTarget(items.length === 1 ? items[0].account || "review" : "");
    setNewName(items.length === 1 ? items[0].name : "");
    setToRoot(false);
    setDestination(items.length === 1 ? items[0].folder : "");
  }
  function go(id: string, address: string, path: string) {
    clear();
    setBrand(id);
    setQuery("");
    setAccount(address);
    setFolder(path);
    setSource("");
    setFlat(false);
    setNotice("");
    setError("");
    const q = new URLSearchParams();
    if (id) q.set("brand", id);
    if (address) q.set("account", address);
    if (path) q.set("folder", path);
    window.history.replaceState(null, "", "/files" + (q.size ? "?" + q : ""));
  }
  function show(id: string) {
    go(id, "", "");
    setUploadTo(id ? brandSender(id, senders) : "");
  }
  function enter(path: string) {
    go(brand, account, path);
  }
  async function add(address: string, path: string) {
    if (busy || !data) return false;
    const checked = createFolder.safeParse({
      revision: data.revision,
      create: { account: address, path },
    });
    if (!checked.success) {
      setError(
        "Use up to 8 folder levels with 1–80 characters each. Separate levels with a slash.",
      );
      return false;
    }
    const clean = checked.data.create.path;
    try {
      setError("");
      setBusy("Creating folder…");
      const saved = savedOrganization.parse(await post(accountEndpoint, checked.data));
      setData({ ...data, ...saved });
      go(fileBusiness(address), address, clean);
      setUploadTo(senders.includes(address) ? address : "");
      setNotice("Folder ready · " + displayPath(clean));
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy("");
    }
  }
  function refresh() {
    clear();
    setPaused(false);
    setReady(false);
    setSync("");
    setIssue("");
    setNotice("");
    setError("");
    setReload((x) => x + 1);
  }
  async function organize() {
    if (!data || !chosen.length || busy) return;
    const checked = fileChanges.safeParse({
      revision: data.revision,
      changes: chosen.map((f) => ({
        id: f.id,
        name: chosen.length === 1 ? newName : f.name,
        folder: toRoot ? "" : destination.trim() || f.folder,
        account: target === "review" ? "" : target || f.account,
      })),
    });
    if (!checked.success) {
      setError(
        "Check the account and display name. Folder paths allow up to 8 levels of 80 characters each, separated by slashes.",
      );
      return;
    }
    try {
      setError("");
      setBusy("Saving organization…");
      const saved = savedOrganization.parse(await post(accountEndpoint, checked.data));
      setData({ ...data, ...saved });
      setNotice(
        "Updated " +
          chosen.length +
          " file" +
          (chosen.length === 1 ? "" : "s") +
          ". Original links are unchanged.",
      );
      clear();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy("");
    }
  }
  async function upload(batch: File[]) {
    if (!batch.length || !uploadTo || busy || !data) return;
    const root = prefix("account:" + uploadTo);
    const used = new Set(
      data.files.filter((f) => f.id.startsWith(root)).map((f) => f.id.slice(root.length)),
    );
    const path = uploadHere ? folder : "";
    const changes: FileChange[] = [];
    const failed: string[] = [];
    let saved = 0;
    setError("");
    setNotice("");
    try {
      for (const f of batch) {
        try {
          if (!filename.safeParse(f.name).success)
            throw new Error("Use a supported file type and a short, safe filename.");
          const name = uploadName(f.name, used);
          const payload =
            name === f.name
              ? f
              : new File([f], name, { type: f.type, lastModified: f.lastModified });
          setBusy("Uploading " + name);
          await uploadFile("account:" + uploadTo, payload, (p) =>
            setBusy("Uploading " + name + " · " + p + "%"),
          );
          used.add(name);
          saved++;
          if (path)
            changes.push({ id: root + name, account: uploadTo, folder: path, name: f.name });
        } catch (e) {
          failed.push(f.name + " — " + errorMessage(e));
        }
      }
      if (saved) {
        let revision = data.revision;
        for (let n = 0; n < changes.length; n += 100) {
          try {
            const result = savedOrganization.parse(
              await post(accountEndpoint, { revision, changes: changes.slice(n, n + 100) }),
            );
            revision = result.revision;
          } catch (e) {
            failed.push(
              "Uploads are stored, but some folder assignments need review. " + errorMessage(e),
            );
            break;
          }
        }
        const updated = catalog.parse(await read(accountEndpoint));
        setData(updated);
        go(fileBusiness(uploadTo), uploadTo, path);
        if (!path) setFlat(true);
        setUploadTo(uploadTo);
        setNotice(
          saved +
            " uploaded to " +
            uploadTo +
            (path && !failed.length ? " · " + displayPath(path) : "") +
            ".",
        );
      }
      if (failed.length) setError(failed.join(" "));
    } catch {
      setError("Uploads finished but the list could not be verified. Refresh before retrying.");
    } finally {
      setBusy("");
    }
  }
  async function emailFile(f: AccountFile, from: string) {
    if (busy) return;
    setError("");
    setBusy("Preparing draft…");
    try {
      const saved = z
        .object({ draftId: z.uuid() })
        .parse(await post("/api/file-draft", { id: f.id, from }));
      router.push("/mail/compose?draft=" + saved.draftId);
    } catch (e) {
      setError(errorMessage(e));
      setBusy("");
    }
  }
  const available = accounts.filter((a) => !brand || fileBusiness(a) === brand);
  const canUpload = (a: string) =>
    (!brand || fileBusiness(a) === brand) && (!account || account === a);
  const uploadOptions = senders.filter(canUpload);
  const creationOptions = available.filter(canUpload);
  return (
    <div className="hq-page space-y-4 py-4 [overflow-wrap:anywhere] sm:py-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold tracking-tight">Files</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Private uploads, partnership files and email attachments
          </p>
        </div>
        <Button size="sm" variant="outline" disabled={!!busy} onClick={refresh}>
          <RefreshCw size={15} />
          Refresh
        </Button>
        <Link
          href={"/mail" + (brandLabel(brand) ? "?brand=" + brand : "")}
          className="inline-flex h-8 items-center gap-2 rounded-md border px-3 text-sm hover:bg-muted"
        >
          <Mail size={15} />
          Mail
        </Link>
      </header>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[clamp(14rem,16vw,21rem)_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-4">
          <nav
            aria-label="File accounts"
            className="flex gap-1 overflow-x-auto rounded-xl border bg-card p-2 lg:flex-col"
          >
            {groups
              .filter(
                (g) => g.id !== "other" || files.some((f) => fileBusiness(f.account) === "other"),
              )
              .map((g) => {
                const Icon = g.id === brand ? FolderOpen : Folder;
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={!!busy}
                    aria-pressed={g.id === brand}
                    onClick={() => show(g.id)}
                    className={cn(
                      "flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-sm font-medium hover:bg-muted",
                      g.id === brand &&
                        "bg-teal-50 text-teal-900 dark:bg-teal-950 dark:text-teal-100",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {g.label}
                    <span className="ml-auto pl-1 text-xs tabular-nums opacity-75">
                      {files.filter((f) => !g.id || fileBusiness(f.account) === g.id).length}
                    </span>
                  </button>
                );
              })}
          </nav>
          {uploadOptions.length > 0 && (
            <div className="grid grid-cols-1 gap-2 rounded-xl border bg-card p-3">
              <label htmlFor="file-account" className="text-sm font-semibold">
                Upload to account
              </label>
              <select
                id="file-account"
                disabled={!!busy}
                value={uploadTo}
                className={style + " w-full"}
                onChange={(e) => setUploadTo(e.target.value)}
              >
                <option value="">Choose an address</option>
                {uploadOptions.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {uploadHere && (
                <p className="break-words text-xs font-medium text-teal-800 dark:text-teal-300">
                  {displayPath(folder)}
                </p>
              )}
              <input
                hidden
                ref={fileInput}
                type="file"
                multiple
                accept={acceptFiles}
                onChange={(e) => {
                  void upload(Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
              <Button
                disabled={!ready || !uploadTo || !!busy}
                onClick={() => fileInput.current?.click()}
              >
                <Upload size={16} />
                {uploadHere ? "Upload here" : "Upload files"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Up to 250 MB each. Existing files stay intact.
              </p>
            </div>
          )}
          <div className="space-y-1 px-1 text-xs text-muted-foreground" role="status">
            {paused
              ? "Attachment scan paused"
              : sync ||
                (!ready
                  ? "Loading files…"
                  : issue
                    ? "Partial attachment index"
                    : "Attachment scan complete")}
            {(sync || paused) && (
              <button
                className="ml-2 font-medium text-primary underline"
                onClick={() => setPaused(!paused)}
              >
                {paused ? "Resume" : "Pause"}
              </button>
            )}
          </div>
        </aside>
        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="mr-auto flex items-center gap-2 text-lg font-semibold">
              {groups.find((g) => g.id === brand)?.label}
              <span className="text-sm font-normal text-muted-foreground">
                {filtering ? rows.length : tree.within.length}{" "}
                {(filtering ? rows.length : tree.within.length) === 1 ? "file" : "files"}
              </span>
            </h2>
            <div className="relative min-w-44 flex-1 sm:max-w-sm 2xl:max-w-lg">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                aria-label="Search files"
                type="search"
                placeholder="Search files and subfolders"
                className="pl-9"
                value={query}
                onChange={(e) => {
                  clear();
                  setQuery(e.target.value);
                }}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
            <select
              disabled={brand === "review"}
              className={style}
              value={account}
              aria-label="Mailbox"
              onChange={(e) => {
                const a = e.target.value;
                go(brand, a, "");
                setUploadTo(
                  a ? (senders.includes(a) ? a : "") : brand ? brandSender(brand, senders) : "",
                );
              }}
            >
              <option value="">All addresses</option>
              {available.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              className={style}
              aria-label="Folder"
              value={folder}
              onChange={(e) => {
                enter(e.target.value);
              }}
            >
              <option value="">All folders</option>
              {folders.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <select
              className={style}
              aria-label="Source"
              value={source}
              onChange={(e) => {
                clear();
                setSource(e.target.value);
              }}
            >
              <option value="">All sources</option>
              {Object.entries(labels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              className={style}
              aria-label="Sort files"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="new">Newest first</option>
              <option value="name">Name</option>
              <option value="account">Account</option>
              <option value="size">Largest first</option>
            </select>
          </div>
          <FolderBrowser
            key={brand + "|" + account + "|" + folder}
            title={folderTitle}
            path={folder}
            items={tree.children}
            open={enter}
            add={add}
            addresses={creationOptions}
            preferred={uploadTo}
            disabled={!ready || !!busy}
            flat={flat}
            filtering={filtering}
            toggle={() => {
              clear();
              setQuery("");
              setSource("");
              setFlat(browse);
            }}
          />
          {brand === "review" && (
            <p className="text-sm text-muted-foreground">
              Select files to assign them to the correct account.
            </p>
          )}
          {(notice || busy) && (
            <p role="status" className="rounded-md bg-muted p-3 text-sm">
              {busy || notice}
            </p>
          )}
          {[error, issue, ...(data?.warnings ?? [])].filter(Boolean).map((w) => (
            <p key={w} role="alert" className="text-sm text-bad">
              {w}
            </p>
          ))}
          {chosen.length > 0 && (
            <fieldset
              disabled={!!busy || !ready}
              className="grid min-w-0 grid-cols-1 gap-2 rounded-xl border border-teal-600/30 bg-card p-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <FolderInput size={17} />
                {chosen.length} selected{" "}
                <button className="ml-auto text-xs font-medium underline" onClick={clear}>
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 2xl:grid-cols-[repeat(auto-fit,minmax(17rem,1fr))]">
                <label className="grid min-w-0 gap-1 text-xs">
                  Account
                  <select
                    className={style}
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    <option value="">Keep current accounts</option>
                    <option value="review">Needs review</option>
                    {accounts.map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </label>
                <label className="grid min-w-0 gap-1 text-xs">
                  Move to folder
                  <select
                    className={style}
                    value={
                      toRoot
                        ? "root"
                        : destinations.includes(destination)
                          ? "path:" + destination
                          : destination
                            ? "new"
                            : ""
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      setToRoot(v === "root");
                      setDestination(v.startsWith("path:") ? v.slice(5) : "");
                    }}
                  >
                    <option value="">Keep current folder</option>
                    <option value="root">Account root</option>
                    {destination && !destinations.includes(destination) && (
                      <option value="new">Custom path</option>
                    )}
                    {destinations.map((f) => (
                      <option key={f} value={"path:" + f}>
                        {displayPath(f)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid min-w-0 gap-1 text-xs">
                  Folder path
                  <Input
                    value={destination}
                    placeholder={toRoot ? "Account root" : "Partnerships/Company/Proposals"}
                    list="existing-folders"
                    maxLength={647}
                    onChange={(e) => {
                      setDestination(e.target.value);
                      setToRoot(false);
                    }}
                  />
                </label>
                <datalist id="existing-folders">
                  {destinations.map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
                {chosen.length === 1 && (
                  <label className="grid gap-1 text-xs">
                    Display name
                    <Input
                      maxLength={255}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                    />
                  </label>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="mr-auto text-xs text-muted-foreground">
                  Changes apply to the HQ file list. Original names and links stay intact.
                </p>
                <Button size="sm" onClick={organize}>
                  Save organization
                </Button>
              </div>
            </fieldset>
          )}
          {recent && <h3 className="pt-2 text-sm font-semibold">Recent files</h3>}
          {(rows.length > 0 || !browse || !tree.children.length) && (
            <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
              <div className="flex items-center gap-3 border-b bg-muted/50 px-4 py-3 text-xs font-medium text-muted-foreground">
                <input
                  aria-label="Select up to 100 files"
                  type="checkbox"
                  className="size-4 accent-teal-700"
                  disabled={!selectable.length || !!busy}
                  checked={!!selectable.length && selectable.every((f) => selected.includes(f.id))}
                  onChange={(e) => choose(e.target.checked ? selectable.map((f) => f.id) : [])}
                />
                <span>Select files to organize</span>
                <span className="ml-auto">{bytes(rows.reduce((n, f) => n + f.size, 0))}</span>
              </div>
              {!rows.length && (
                <p className="p-10 text-center text-sm text-muted-foreground">
                  {!ready && !error
                    ? "Opening private files…"
                    : sync && !paused
                      ? "Looking for files…"
                      : folder && browse
                        ? "This folder is empty."
                        : "No files match this view."}
                </p>
              )}
              <ul className="divide-y">
                {rows.map((f) => {
                  const { download, preview, source: original, type } = fileLinks(f);
                  const Icon = type.startsWith("image/")
                    ? ImageIcon
                    : type.startsWith("video/")
                      ? Video
                      : type === "application/zip"
                        ? Archive
                        : FileText;
                  const check = selected.includes(f.id);
                  const from = replySenders([f.account], senders)[0];
                  return (
                    <li
                      key={f.id}
                      className={cn(
                        "flex min-w-0 items-start gap-3 p-4 hover:bg-muted/40",
                        check && "bg-teal-50/60 dark:bg-teal-950/40",
                      )}
                    >
                      <input
                        className="mt-2 size-4 shrink-0 accent-teal-700"
                        type="checkbox"
                        aria-label={"Select " + f.name}
                        disabled={!!busy}
                        checked={check}
                        onChange={() =>
                          choose(check ? selected.filter((id) => id !== f.id) : [...selected, f.id])
                        }
                      />
                      <div className="hidden shrink-0 rounded-lg bg-muted p-2 sm:block">
                        <Icon className="size-5 text-teal-700 dark:text-teal-300" />
                      </div>
                      <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] xl:items-center">
                        <div className="min-w-0">
                          <a
                            className="block truncate text-sm font-semibold hover:underline"
                            title={f.name}
                            href={preview || download}
                            target={preview ? "_blank" : undefined}
                            rel="noopener noreferrer"
                          >
                            {f.name}
                          </a>
                          <p
                            className="mt-1 truncate text-xs text-muted-foreground"
                            title={f.context}
                          >
                            {f.context || labels[f.source]} · {bytes(f.size)} ·{" "}
                            {shortDate.format(new Date(f.createdAt))}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium" title={f.account}>
                            {f.account || "Needs review"}
                          </p>
                          <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5">
                              {labels[f.source]}
                            </span>
                            {f.folder && f.folder !== folder && (
                              <button
                                title={displayPath(f.folder)}
                                className="truncate text-left text-teal-800 hover:underline dark:text-teal-300"
                                onClick={() => enter(f.folder)}
                              >
                                {displayPath(f.folder)}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-primary">
                          {original && (
                            <Link
                              className="inline-flex items-center gap-1 hover:underline"
                              href={original}
                            >
                              Email
                              <ArrowUpRight size={13} />
                            </Link>
                          )}
                          {preview && (
                            <a
                              className="hover:underline"
                              href={preview}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Preview
                            </a>
                          )}
                          <a
                            aria-label={"Download " + f.name}
                            title="Download"
                            className="rounded-md p-1.5 hover:bg-muted"
                            href={download}
                            download
                          >
                            <Download size={16} />
                          </a>
                          {from && f.size <= 24 * 1024 * 1024 && type && (
                            <button
                              className="inline-flex items-center gap-1 rounded-md border px-2 py-1.5 hover:bg-muted"
                              title={"Prepare a draft from " + from}
                              disabled={!!busy || !ready}
                              onClick={() => emailFile(f, from)}
                            >
                              <Mail size={14} />
                              Email file
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
