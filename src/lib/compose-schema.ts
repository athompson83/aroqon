import { z } from "zod";
import { filename, folder } from "./lead-file-schema";

export const maxAttachmentBytes = 24 * 1024 * 1024;

// Incomplete recipients, subject, and body are valid while editing.
const header = z.string().regex(/^[^\r\n\u2028\u2029]*$/);
export const mailDraft = z.strictObject({
  id: z.uuid(),
  replyId: z.uuid().optional(),
  from: z.email().or(z.literal("")),
  to: header.max(5000),
  subject: header.max(500),
  body: z.string().max(100000),
  lead: folder.or(z.literal("")),
  attachments: z
    .array(filename)
    .max(30)
    .refine((names) => new Set(names).size === names.length),
  updatedAt: z.iso.datetime().or(z.literal("")),
});
export type MailDraft = z.infer<typeof mailDraft>;

export const composeRequest = z.strictObject({
  action: z.enum(["save", "review", "send", "discard"]),
  draft: mailDraft,
});

export function parseRecipients(to: string) {
  const addresses = to.split(/[,;]/).map((v) => v.trim().toLowerCase());
  return z
    .array(z.email())
    .min(1)
    .max(50)
    .safeParse([...new Set(addresses)]);
}
