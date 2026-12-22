import "server-only";
import { Resend } from "resend";
import { z } from "zod";
import { isOwner } from "@/lib/auth";
import { env } from "@/lib/env";
import { loadDashboard } from "@/lib/hq";
import { organize } from "@/lib/mail-organize";

export const dynamic = "force-dynamic";

const query = z
  .strictObject({
    direction: z.enum(["received", "sent"]),
    after: z.uuid().optional(),
    id: z.uuid().optional(),
  })
  .refine((q) => Boolean(q.after) !== Boolean(q.id));

// Project only the envelope. A direct lookup can contain HTML, headers and signed URLs.
const envelope = z.object({
  id: z.uuid(),
  from: z.string(),
  to: z.array(z.string()),
  subject: z
    .string()
    .nullish()
    .transform((value) => value ?? ""),
  created_at: z.string().min(1),
  received_for: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? undefined),
  last_event: z.string().nullish(),
});
const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};
const fail = (status: number) => new Response(null, { status, headers });
const unavailable = (status: number | null) =>
  fail(status === 404 || status === 429 ? status : 502);

export async function GET(req: Request) {
  try {
    if (!(await isOwner())) return fail(401);
    const url = new URL(req.url);
    const origin = req.headers.get("origin");
    if ((origin && origin !== url.origin) || req.headers.get("sec-fetch-site") === "cross-site")
      return fail(403);
    const parsed = query.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success || url.searchParams.size !== 2) return fail(400);
    const { direction, after, id } = parsed.data;
    const { emails } = new Resend(env().RESEND_API_KEY);
    let rows: z.output<typeof envelope>[];
    let more = false;
    if (id) {
      const result =
        direction === "sent"
          ? await emails.get(id)
          : await emails.receiving.get(id, { html_format: "cid" });
      if (result.error) return unavailable(result.error.statusCode);
      const message = envelope.parse(result.data);
      if (message.id !== id) return fail(502);
      rows = [message];
    } else {
      const api = direction === "sent" ? emails : emails.receiving;
      const result = await api.list({ after, limit: 100 });
      if (result.error) return unavailable(result.error.statusCode);
      rows = z.array(envelope).max(100).parse(result.data.data);
      more = result.data.has_more;
      if (more && (!rows.length || rows.at(-1)?.id === after)) return fail(502);
    }
    const raw = rows.map((row) => ({ ...row, direction }));
    const items = organize(raw, (await loadDashboard()).triage);
    // organize sorts dates, but pagination must advance using Resend's actual last ID.
    const byId = new Map(items.map((item) => [item.id, item]));
    return Response.json({ mails: raw.map((row) => byId.get(row.id)), more }, { headers });
  } catch {
    return fail(502);
  }
}
