import { z } from "zod";

const formats = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  zip: "application/zip",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
  srt: "application/x-subrip",
  vtt: "text/vtt",
};
export const maxFileSize = 250 * 1024 * 1024;
export const acceptFiles = Object.keys(formats)
  .map((ext) => "." + ext)
  .join(",");
export function fileType(name: string) {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return Object.hasOwn(formats, ext) ? formats[ext as keyof typeof formats] : "";
}

// Names are a single path segment. No URL escapes, control characters or nested paths.
export const filename = z
  .string()
  .min(3)
  .max(180)
  .regex(/^[\p{L}\p{N}_()-][\p{L}\p{M}\p{N} _.,()'\-]*\.[a-zA-Z0-9]+$/u)
  .refine((name) => !name.includes("..") && !!fileType(name));

// A mailbox is one canonical storage segment. In particular, reject URL
// escapes rather than allowing two spellings of the same object path.
const mailbox = z
  .email()
  .max(254)
  .regex(/^[a-z0-9_.'+-]+@[a-z0-9.-]+$/);
export function accountEmail(lead: string) {
  return lead.startsWith("account:") ? lead.slice("account:".length) : null;
}
export const folder = z.union([
  z.string().regex(/^[a-z0-9-]{1,80}$/),
  z
    .string()
    .startsWith("inquiry:")
    .refine((v) => z.uuid().safeParse(v.slice(8)).success),
  z.string().refine((v) => mailbox.safeParse(accountEmail(v)).success),
]);
export function prefix(lead: string) {
  const value = folder.parse(lead);
  const email = accountEmail(value);
  if (email) return "accounts/" + email + "/";
  return value.startsWith("inquiry:")
    ? "inquiries/" + value.slice(8) + "/"
    : "leads/" + value + "/";
}
export const uploadInput = z.strictObject({
  lead: folder,
  name: filename,
  size: z.int().positive().max(maxFileSize),
});
export const descriptor = z.object({
  id: filename,
  name: filename,
  size: z.int().positive(),
  type: z.string(),
  createdAt: z.iso.datetime(),
});
export type LeadFile = z.infer<typeof descriptor>;
