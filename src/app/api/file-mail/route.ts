import "server-only";
import { setTimeout as wait } from "node:timers/promises";
import { Resend } from "resend";
import { z } from "zod";
import type { AccountFile } from "@/lib/account-files";
import { isOwner } from "@/lib/auth";
import { env } from "@/lib/env";
import { addressOf, projectFor } from "@/lib/mail-organize";

export const dynamic = "force-dynamic";
const query = z
  .strictObject({
    direction: z.enum(["received", "sent"]),
    after: z.uuid().optional(),
    id: z.uuid().optional(),
  })
  .refine((q) => !q.id || (q.direction === "sent" && !q.after));

const email = z.email().max(254);
const attachment = z.object({
  id: z.uuid(),
  filename: z.string().nullish(),
  size: z.int().nonnegative(),
});
const envelope = z.object({
  id: z.uuid(),
  from: z.string(),
  to: z.array(z.string()),
  received_for: z.array(z.string()).nullish(),
  subject: z.string().nullish(),
  created_at: z.string().transform((s) => new Date(s).toISOString()),
});
const inbound = envelope.extend({ attachments: z.array(attachment) });
const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};
const fail = (status: number) => new Response(null, { status, headers });
const unavailable = (status: number | null) =>
  fail(status === 404 || status === 429 ? status : 502);
const page = (files: AccountFile[], next: string | null, scanned?: string[]) =>
  Response.json(
    { files, next, ...(scanned && { first: scanned[0] ?? null, scanned }) },
    { headers },
  );

function indexFiles(
  source: "sent" | "received",
  message: z.output<typeof envelope>,
  attachments: z.output<typeof attachment>[],
): AccountFile[] {
  const addresses =
    source === "sent"
      ? [message.from]
      : message.received_for?.length
        ? message.received_for
        : message.to;
  const accounts = [
    ...new Set(
      addresses.map(addressOf).filter((a) => email.safeParse(a).success && projectFor([a])),
    ),
  ];
  return attachments.map((file) => ({
    id: [source, message.id, file.id].join(":"),
    name:
      file.filename
        ?.replace(/[\p{Cc}\p{Cf}\p{Cs}<>:"/\\|?*]/gu, "_")
        .trim()
        .replace(/^[. ]+/, "")
        .slice(0, 240) || "attachment",
    source,
    size: file.size,
    account: accounts.length === 1 ? accounts[0] : "",
    context: message.subject ?? "",
    createdAt: message.created_at,
    folder: "",
  }));
}

// Share the two-requests-per-second allowance across calls in this instance.
// A separate instance may still exhaust the provider quota, so preserve 429s.
let nextCall = 0;
async function pace(signal: AbortSignal) {
  while (true) {
    signal.throwIfAborted();
    const now = Date.now();
    if (now >= nextCall) {
      nextCall = now + 510;
      return;
    }
    await wait(nextCall - now, undefined, { signal });
  }
}

export async function GET(req: Request) {
  try {
    if (!(await isOwner())) return fail(401);
    const url = new URL(req.url);
    const origin = req.headers.get("origin");
    if ((origin && origin !== url.origin) || req.headers.get("sec-fetch-site") === "cross-site")
      return fail(403);
    const parsed = query.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success || url.searchParams.size !== Object.keys(parsed.data).length)
      return fail(400);
    const { direction, id, after } = parsed.data;
    const { emails } = new Resend(env().RESEND_API_KEY);
    await pace(req.signal);
    if (direction === "received") {
      const result = await emails.receiving.list({ limit: 100, after });
      if (result.error) return unavailable(result.error.statusCode);
      const rows = z.array(inbound).max(100).parse(result.data.data);
      const next = rows.at(-1)?.id;
      if (result.data.has_more && (!next || next === after)) return fail(502);
      return page(
        rows.flatMap((row) => indexFiles("received", row, row.attachments)),
        result.data.has_more ? next! : null,
      );
    }

    let rows: z.output<typeof envelope>[];
    let more = false;
    if (id) {
      const result = await emails.get(id);
      if (result.error) return unavailable(result.error.statusCode);
      const message = envelope.parse(result.data);
      if (message.id !== id) return fail(502);
      rows = [message];
    } else {
      const result = await emails.list({ limit: 100, after });
      if (result.error) return unavailable(result.error.statusCode);
      rows = z.array(envelope).max(100).parse(result.data.data);
      more = result.data.has_more;
      if ((more && !rows.length) || rows.some((row) => row.id === after)) return fail(502);
    }

    // Sent envelopes lack attachment metadata. Pace up to six provider lookups
    // and resume *after* the last fully indexed envelope, including skipped relays.
    let remaining = 6;
    const scanned: string[] = [];
    const files: AccountFile[] = [];
    for (const message of rows) {
      if (id || addressOf(message.from) !== "forwarding@riseswfl.com") {
        const attachments: z.output<typeof attachment>[] = [];
        let last: string | undefined;
        do {
          if (remaining-- === 0) {
            const cursor = scanned.at(-1);
            return cursor ? page(files, cursor, scanned) : fail(502);
          }
          await pace(req.signal);
          const result = await emails.attachments.list({
            emailId: message.id,
            limit: 100,
            after: last,
          });
          if (result.error) return unavailable(result.error.statusCode);
          const items = z.array(attachment).max(100).parse(result.data.data);
          attachments.push(...items);
          if (!result.data.has_more) break;
          const next = items.at(-1)?.id;
          if (!next || next === last) return fail(502);
          last = next;
        } while (last);
        files.push(...indexFiles("sent", message, attachments));
      }
      scanned.push(message.id);
    }
    return page(files, more ? scanned.at(-1)! : null, id ? undefined : scanned);
  } catch {
    return fail(502);
  }
}
