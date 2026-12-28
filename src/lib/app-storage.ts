import "server-only";
import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from "@vercel/blob";
import { mergeReadings, portfolio } from "./app-portfolio";

const path = "app-portfolio/ios-v1.json";

export async function readApps() {
  const file = await get(path, { access: "private", useCache: false });
  if (!file) return { rows: [], exists: false };
  if (file.statusCode !== 200 || !file.stream) throw new Error("Private portfolio unavailable");
  const raw: unknown = await new Response(file.stream).json();
  return { rows: portfolio.parse(raw), exists: true };
}

const failure = (error: string) => ({ ok: false as const, error });

export async function importApps(input: unknown) {
  // Use the storage API's revision, not a potentially weak ETag from a compressed
  // download. Capture it BEFORE reading so another writer cannot win unnoticed.
  let revision: string | null;
  try {
    revision = (await head(path)).etag;
    if (!revision || revision.startsWith("W/"))
      return failure("Missing storage revision. Retry later.");
  } catch (error) {
    if (!(error instanceof BlobNotFoundError))
      return failure("Could not read the storage revision.");
    revision = null;
  }
  const { rows, exists } = await readApps();
  if (exists !== Boolean(revision)) return failure("App data changed. Reload before saving.");
  let next;
  try {
    next = mergeReadings(rows, input, Date.now());
  } catch (e) {
    return failure(e instanceof Error ? e.message.slice(0, 230) : "Check the app data.");
  }
  const content = JSON.stringify(next);
  if (content !== JSON.stringify(rows)) {
    try {
      await put(path, content, {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
        allowOverwrite: !!revision,
        ...(revision ? { ifMatch: revision } : {}),
      });
    } catch (error) {
      // A racing, identical import may already have committed these exact rows.
      const current = await readApps();
      if (JSON.stringify(current.rows) === content) return { ok: true as const, data: next.length };
      if (error instanceof BlobPreconditionFailedError)
        return failure("Storage revision changed. Reload before saving.");
      return failure("Private storage rejected this update. Check the saved readings.");
    }
    const check = await readApps();
    if (JSON.stringify(check.rows) !== content)
      return failure("Read-back did not match. Reload before retrying.");
  }
  return { ok: true as const, data: next.length };
}
