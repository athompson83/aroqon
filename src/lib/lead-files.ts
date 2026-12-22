import { z } from "zod";
import { descriptor, fileType, prefix, uploadInput, type LeadFile } from "./lead-file-schema";
export { acceptFiles, maxFileSize, type LeadFile } from "./lead-file-schema";

const endpoint = "/api/lead-files";
export function fileHref(lead: string, file: LeadFile, download = false) {
  const query = new URLSearchParams({ lead, file: file.id });
  if (download) query.set("download", "1");
  return endpoint + "?" + query;
}
async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: "no-store" }).catch(() => null);
  if (response?.redirected || response?.status === 401)
    throw new Error("Sign in to HQ again to access files.");
  if (!response?.ok) throw new Error("HQ could not access private storage. Please try again.");
  return response.json().catch(() => null);
}
export async function listFiles(lead: string): Promise<LeadFile[]> {
  const result = z
    .array(descriptor)
    .safeParse(await request(endpoint + "?" + new URLSearchParams({ lead })));
  if (!result.success) throw new Error("Could not load the file list.");
  return result.data;
}
export async function uploadFile(
  lead: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<LeadFile> {
  const input = uploadInput.safeParse({ lead, name: file.name, size: file.size });
  if (!input.success)
    throw new Error(
      "Use a short filename and a supported video, document, image, caption or ZIP format.",
    );
  const { put } = await import("@vercel/blob/client");
  const data = await request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input.data),
  });
  const grant = z.object({ token: z.string().min(1) }).safeParse(data);
  if (!grant.success) throw new Error("Could not start the upload.");
  const pathname = prefix(lead) + file.name;
  const type = fileType(file.name);
  try {
    const saved = await put(pathname, file, {
      access: "private",
      contentType: type,
      token: grant.data.token,
      multipart: file.size > 8 * 1024 * 1024,
      onUploadProgress: (p) => onProgress(Math.round(p.percentage)),
    });
    if (saved.pathname !== pathname) throw new Error();
  } catch {
    throw new Error(
      "Upload failed. Check the connection or use a different filename if this one exists.",
    );
  }
  return {
    id: file.name,
    name: file.name,
    type,
    size: file.size,
    createdAt: new Date().toISOString(),
  };
}
