import { fileBusiness, type AccountFile, type FolderEntry } from "./account-files";

export const pathParts = (path: string) => (path ? path.split("/") : []);
export function parents(path: string) {
  return pathParts(path).map((_, idx, parts) => parts.slice(0, idx + 1).join("/"));
}
export function inFolder(path: string, parent: string) {
  return !parent || path === parent || path.startsWith(parent + "/");
}

export function folderView(
  files: AccountFile[],
  entries: FolderEntry[],
  brand: string,
  account: string,
  current: string,
) {
  const included = (address: string) =>
    (!brand || fileBusiness(address) === brand) && (!account || account === address);
  const scoped = files.filter((f) => included(f.account));
  const counts = new Map<string, number>();
  for (const row of entries) {
    if (!included(row.account)) continue;
    for (const p of parents(row.path)) counts.set(p, 0);
  }
  for (const f of scoped)
    for (const p of parents(f.folder)) counts.set(p, (counts.get(p) ?? 0) + 1);
  const paths = Array.from(counts.keys()).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
  );
  const depth = pathParts(current).length;
  const children = paths
    .filter((p) => inFolder(p, current) && pathParts(p).length === depth + 1)
    .map((path) => ({
      path,
      name: pathParts(path)[depth],
      count: counts.get(path) ?? 0,
    }));
  const within = scoped.filter((f) => inFolder(f.folder, current));
  const direct = within.filter((f) => f.folder === current);
  return { children, paths, within, direct };
}

// A flat storage key can already be in use in a different logical folder.
// Preserve the public filename in HQ and keep the stored extension readable.
export function uploadName(name: string, used: Set<string>) {
  if (!used.has(name)) return name;
  const dot = name.lastIndexOf(".");
  if (dot < 1) return name;
  for (let i = 2; i < 10000; i++) {
    const end = " (" + i + ")" + name.slice(dot);
    const candidate = name.slice(0, Math.min(dot, 180 - end.length)).trimEnd() + end;
    if (!used.has(candidate)) return candidate;
  }
  throw new Error("Choose a different filename.");
}
