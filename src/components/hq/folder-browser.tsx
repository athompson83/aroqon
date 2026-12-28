"use client";

import { Fragment, useState } from "react";
import { ArrowLeft, ChevronRight, Folder, FolderPlus, List, LayoutGrid } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parents, pathParts } from "@/lib/file-folders";

interface Props {
  title: string;
  path: string;
  items: { path: string; name: string; count: number }[];
  open: (path: string) => void;
  add: (address: string, path: string) => Promise<boolean>;
  addresses: string[];
  preferred: string;
  disabled: boolean;
  flat: boolean;
  toggle: () => void;
  filtering: boolean;
}

export function FolderBrowser({
  title,
  path,
  items,
  open,
  add,
  addresses,
  preferred,
  disabled,
  flat,
  toggle,
  filtering,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [owner, setOwner] = useState("");
  const [name, setName] = useState("");
  const crumbs = parents(path);
  const parts = pathParts(path);
  const showChildren = !flat && !filtering;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2">
        <nav
          aria-label="Folder path"
          className="flex min-w-0 flex-1 basis-56 flex-wrap items-center gap-1 text-sm"
        >
          {!!path && (
            <Button
              aria-label="Up one folder"
              size="icon"
              variant="ghost"
              className="mr-1 size-7"
              onClick={() => open(crumbs.at(-2) ?? "")}
            >
              <ArrowLeft />
            </Button>
          )}
          <button
            onClick={() => open("")}
            className="rounded px-1 py-1 font-medium text-teal-800 hover:underline dark:text-teal-300"
            aria-current={!path ? "location" : undefined}
          >
            {title}
          </button>
          {crumbs.map((p, i) => (
            <Fragment key={p}>
              <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              {p === path ? (
                <span className="max-w-full break-words px-1 font-semibold" aria-current="location">
                  {parts[i]}
                </span>
              ) : (
                <button
                  className="max-w-full break-words rounded px-1 py-1 font-medium text-teal-800 hover:underline dark:text-teal-300"
                  onClick={() => open(p)}
                >
                  {parts[i]}
                </button>
              )}
            </Fragment>
          ))}
        </nav>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={toggle}>
            {showChildren ? (
              <>
                <List />
                List all files
              </>
            ) : (
              <>
                <LayoutGrid />
                Browse folders
              </>
            )}
          </Button>
          {addresses.length > 0 && crumbs.length < 8 && (
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                setName("");
                setOwner(
                  addresses.includes(preferred)
                    ? preferred
                    : addresses.length === 1
                      ? addresses[0]
                      : "",
                );
                setEditing(!editing);
              }}
            >
              <FolderPlus />
              {path ? "New subfolder" : "New folder"}
            </Button>
          )}
        </div>
      </div>
      {editing && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (name.trim() && owner && (await add(owner, (path ? path + "/" : "") + name.trim())))
              setEditing(false);
          }}
          className="rounded-lg border bg-card p-3"
        >
          <fieldset className="flex flex-wrap items-end gap-3" disabled={disabled}>
            <label className="grid min-w-0 flex-1 basis-52 gap-1 text-xs font-medium">
              Account
              <select
                className="h-9 w-full min-w-0 rounded-md border bg-card px-2 text-sm"
                value={owner}
                required
                onChange={(e) => setOwner(e.target.value)}
              >
                <option value="">Select an address</option>
                {addresses.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 flex-1 basis-56 gap-1 text-xs font-medium">
              Folder name
              <Input
                value={name}
                maxLength={647}
                required
                placeholder="Proposals or Proposals/2027"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <Button type="button" onClick={() => setEditing(false)} variant="ghost">
              Cancel
            </Button>
            <Button disabled={!name.trim() || !owner} type="submit">
              Create folder
            </Button>
          </fieldset>
        </form>
      )}
      {showChildren && items.length > 0 && (
        <section
          aria-label="Subfolders"
          className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-2"
        >
          {items.map((item) => (
            <button
              type="button"
              key={item.path}
              title={item.name}
              onClick={() => open(item.path)}
              className="group flex min-w-0 items-center gap-3 rounded-xl border bg-card px-4 py-3.5 text-left transition-colors hover:border-teal-700/40 hover:bg-teal-50/50 focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-teal-950/40"
            >
              <Folder
                className="size-7 shrink-0 fill-teal-100 text-teal-700 dark:fill-teal-950 dark:text-teal-300"
                strokeWidth={1.6}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{item.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {item.count} {item.count === 1 ? "file" : "files"}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
