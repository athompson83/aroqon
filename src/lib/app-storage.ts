import "server-only";
import { get, put } from "@vercel/blob";
import { mergeReadings, portfolio } from "./app-portfolio";

const path = "app-portfolio/ios-v1.json";

export async function readApps() {
  const file = await get(path, { access: "private", useCache: false });
  if (!file) return { rows: [], etag: null };
  if (file.statusCode !== 200 || !file.stream || !file.blob.etag)
    throw new Error("Private portfolio unavailable");
  const raw: unknown = await new Response(file.stream).json();
  return { rows: portfolio.parse(raw), etag: file.blob.etag };
}

export async function importApps(input: unknown) {
  const { rows, etag } = await readApps();
  let next;
  try {
    next = mergeReadings(rows, input, Date.now());
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message.slice(0, 230) : "Check the app data." };
  }
  const content = JSON.stringify(next);
  if (content !== JSON.stringify(rows)) {
    await put(path, content, {
      access: "private",
      addRandomSuffix: false,
      contentType: "application/json",
      allowOverwrite: !!etag,
      ...(etag ? { ifMatch: etag } : {}),
    });
    const check = await readApps();
    if (JSON.stringify(check.rows) !== content) throw new Error("Save not confirmed");
  }
  return { ok: true as const, data: next.length };
}
