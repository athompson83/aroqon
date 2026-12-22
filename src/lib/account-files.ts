import { z } from "zod";
import { projectFor } from "./mail-organize";
import { filename, folder, prefix } from "./lead-file-schema";
import { brandForProject } from "./mail-brands";

export function fileLocation(id: string) {
  const [kind, parent, name, ...extra] = id.split("/");
  if (!parent || extra.length || !filename.safeParse(name).success) return null;
  const key =
    kind === "inquiries" ? "inquiry:" + parent : kind === "accounts" ? "account:" + parent : parent;
  if (!folder.safeParse(key).success || prefix(key) + name !== id) return null;
  return { lead: key, name };
}
export function mailLocation(id: string) {
  const [direction, message, file, ...extra] = id.split(":");
  if (
    extra.length ||
    !["received", "sent"].includes(direction) ||
    !z.uuid().safeParse(message).success ||
    !z.uuid().safeParse(file).success
  )
    return null;
  return { direction, message, file };
}

const owner = z
  .email()
  .max(254)
  .refine((v) => v === v.toLowerCase() && !!projectFor([v]))
  .or(z.literal(""));
const fileId = z
  .string()
  .max(550)
  .refine((v) => Boolean(fileLocation(v) || mailLocation(v)));
const label = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[^\p{Cc}\p{Cf}\\/]+$/u)
  .refine((s) => s !== "." && s !== "..");
export const fileChange = z.strictObject({
  id: fileId,
  account: owner,
  folder: label.max(80).or(z.literal("")),
  name: label,
});
export const fileChanges = z.strictObject({
  revision: z.string().min(1).max(200),
  changes: z
    .array(fileChange)
    .min(1)
    .max(100)
    .refine((changes) => new Set(changes.map((c) => c.id)).size === changes.length),
});
export const accountFile = z.object({
  id: fileId,
  account: z.string(),
  folder: z.string(),
  name: z.string(),
  source: z.enum(["received", "sent", "upload", "lead", "draft", "inquiry"]),
  size: z.number().nonnegative(),
  createdAt: z.string(),
  context: z.string(),
});
export type AccountFile = z.infer<typeof accountFile>;
export const catalog = z.object({
  files: z.array(accountFile),
  overrides: z.array(fileChange),
  revision: z.string(),
  warnings: z.array(z.string()),
});
export const mailCatalog = z.object({ files: z.array(accountFile), next: z.uuid().nullable() });
export type FileChange = z.infer<typeof fileChange>;
export function applyLabels(files: AccountFile[], overrides: FileChange[]) {
  const edits = new Map(overrides.map((o) => [o.id, o]));
  return [...new Map(files.map((f) => [f.id, { ...f, ...edits.get(f.id) }])).values()].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}
export function fileBusiness(account: string) {
  if (!account) return "review";
  return brandForProject(projectFor([account])) || "other";
}
