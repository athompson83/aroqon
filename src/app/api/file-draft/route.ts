import "server-only";
import { put } from "@vercel/blob";
import { Resend } from "resend";
import { z } from "zod";
import { GET as downloadAttachment } from "@/app/api/mail-attachments/route";
import { listAccountFiles } from "@/lib/account-file-backend";
import { fileLocation, mailLocation } from "@/lib/account-files";
import { isOwner } from "@/lib/auth";
import { ComposeError, editDraft, senderList } from "@/lib/compose-backend";
import { maxAttachmentBytes } from "@/lib/compose-schema";
import { env } from "@/lib/env";
import { filename, fileType, prefix } from "@/lib/lead-file-schema";
import { replySenders } from "@/lib/mail-brands";
import { addressOf, projectFor } from "@/lib/mail-organize";

export const dynamic = "force-dynamic";
const input = z.strictObject({ id: z.string().min(1).max(550), from: z.email().max(254) });
const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};
const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
type Mail = NonNullable<ReturnType<typeof mailLocation>>;

// Use the same envelope rules as the file index, never the external sender
// of an inbound email or the recipients of a sent email.
async function mailAccount({ direction, message }: Mail) {
  const { emails } = new Resend(env().RESEND_API_KEY);
  const result =
    direction === "sent"
      ? await emails.get(message)
      : await emails.receiving.get(message, { html_format: "cid" });
  if (result.error)
    throw new ComposeError(
      "Could not verify the original message.",
      result.error.statusCode === 429 ? 429 : 502,
    );
  const envelope = z
    .object({
      id: z.literal(message),
      from: z.string(),
      to: z.array(z.string()),
      received_for: z.array(z.string()).nullish(),
    })
    .parse(result.data);
  const addresses =
    direction === "sent"
      ? [envelope.from]
      : envelope.received_for?.length
        ? envelope.received_for
        : envelope.to;
  const accounts = [
    ...new Set(
      addresses.map(addressOf).filter((a) => z.email().safeParse(a).success && projectFor([a])),
    ),
  ];
  return accounts.length === 1 ? accounts[0] : "";
}

function checkSize(size: number) {
  if (!Number.isSafeInteger(size) || size < 1)
    throw new ComposeError("The file has no valid size.");
  if (size > maxAttachmentBytes) throw new ComposeError("Choose a file of 24 MB or less.", 413);
}

// The existing owner-only download handler checks the provider's attachment
// ID, CDN origin and redirects. No download URL ever comes from the client.
async function copyAttachment(req: Request, { direction, message, file }: Mail, draftId: string) {
  const url = new URL("/api/mail-attachments", req.url);
  url.search = new URLSearchParams({ direction, id: message, file }).toString();
  const response = await downloadAttachment(new Request(url, { signal: req.signal }));
  if (response.status !== 200 || !response.body) {
    throw new ComposeError(
      "Could not retrieve this attachment.",
      response.status === 404 ? 404 : 502,
    );
  }
  const reader = response.body.getReader();
  try {
    const encoded = /; filename\*=UTF-8''([^;]+)$/i.exec(
      response.headers.get("content-disposition") ?? "",
    )?.[1];
    const name = filename.safeParse(encoded && decodeURIComponent(encoded));
    if (!name.success)
      throw new ComposeError("This attachment's file name or format is unsupported.");
    const size = Number(response.headers.get("content-length"));
    checkSize(size);
    // Bound the actual transfer even if the upstream length is inaccurate.
    const bytes = Buffer.alloc(size);
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.length > size - offset) throw new ComposeError("Attachment size changed.", 502);
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== size) throw new ComposeError("The attachment download was incomplete.", 502);
    const path = prefix("mail-" + draftId) + name.data;
    const saved = await put(path, bytes, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: fileType(name.data),
    });
    if (saved.pathname !== path) throw new ComposeError("Could not verify the private copy.", 503);
    return name.data;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function POST(req: Request) {
  try {
    if (!(await isOwner())) return fail(401, "Sign in to HQ first.");
    const url = new URL(req.url);
    if (
      req.headers.get("origin") !== url.origin ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return fail(403, "Create drafts from HQ.");
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      return fail(415, "Expected JSON.");
    if (Number(req.headers.get("content-length")) > 4096) return fail(413, "Request too large.");
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 4096) return fail(413, "Request too large.");
    const parsed = input.safeParse(await new Response(raw).json().catch(() => null));
    if (!parsed.success || url.search) return fail(400, "Select one file and a sender.");
    const { id, from } = parsed.data;
    const stored = fileLocation(id);
    const mail = mailLocation(id);
    if (!stored && !mail) return fail(400, "Invalid file.");
    const senders = senderList();
    if (!senders.includes(from)) return fail(403, "Choose an authorized sender.");

    const { files, overrides } = await listAccountFiles();
    const original = files.find((f) => f.id === id);
    if (stored && !original) return fail(404, "Refresh the file list and select a current file.");
    // A deliberate assignment to review ("") must not fall back to a previous account.
    const account =
      overrides.find((f) => f.id === id)?.account ??
      (mail ? await mailAccount(mail) : original?.account);
    if (!account) return fail(409, "Assign this file to an account first.");
    if (!replySenders([account], senders).includes(from))
      return fail(403, "Choose a sender for this file's project.");
    if (original) checkSize(original.size);

    const draftId = crypto.randomUUID();
    const name = stored ? stored.name : await copyAttachment(req, mail!, draftId);
    await editDraft({
      action: "save",
      draft: {
        id: draftId,
        from,
        to: "",
        subject: "",
        body: "",
        lead: stored?.lead ?? "",
        attachments: [name],
        updatedAt: "",
      },
    });
    return Response.json({ draftId }, { headers });
  } catch (err) {
    if (err instanceof ComposeError) return fail(err.status, err.message);
    return fail(503, "Could not prepare this file. Check your drafts and try again.");
  }
}
