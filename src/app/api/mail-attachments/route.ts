import "server-only";
import { Resend } from "resend";
import { z } from "zod";
import { isOwner } from "@/lib/auth";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
const query = z.strictObject({
  id: z.uuid(),
  direction: z.enum(["sent", "received"]),
  file: z.uuid().optional(),
});
const metadata = z
  .object({
    id: z.uuid(),
    filename: z.string().nullish(),
    size: z.int().nonnegative(),
  })
  .transform(({ id, filename, size }) => ({
    id,
    size,
    name:
      filename
        ?.replace(/[\p{Cc}\p{Cf}\p{Cs}<>:"/\\|?*]/gu, "_")
        .trim()
        .replace(/^[. ]+/, "")
        .slice(0, 240) || "attachment",
  }));
const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
};
const fail = (status: number) => new Response(null, { status, headers });

export async function GET(req: Request) {
  try {
    if (!(await isOwner())) return fail(401);
    const url = new URL(req.url);
    const origin = req.headers.get("origin");
    if ((origin && origin !== url.origin) || req.headers.get("sec-fetch-site") === "cross-site")
      return fail(403);
    const input = query.safeParse(Object.fromEntries(url.searchParams));
    if (!input.success || url.searchParams.size !== Object.keys(input.data).length)
      return fail(400);
    const { id: emailId, direction, file } = input.data;
    const { emails } = new Resend(env().RESEND_API_KEY);
    const api = direction === "sent" ? emails.attachments : emails.receiving.attachments;
    if (!file) {
      const files: z.output<typeof metadata>[] = [];
      let after: string | undefined;
      do {
        const { data, error } = await api.list({ emailId, limit: 100, after });
        if (error) return fail(502);
        const page = z.array(metadata).parse(data.data);
        files.push(...page);
        if (!data.has_more) break;
        const next = page.at(-1)?.id;
        if (!next || after === next || files.length >= 1000) return fail(502);
        after = next;
      } while (after);
      return Response.json(files, { headers });
    }
    // Re-resolve a fresh signed URL only on download. Never expose it to the browser.
    const { data, error } = await api.get({ emailId, id: file });
    if (error) return fail(error.statusCode === 404 ? 404 : 502);
    const { name, id, size } = metadata.parse(data);
    const source = new URL(data.download_url);
    if (
      id !== file ||
      source.origin !== "https://cdn.resend.app" ||
      source.username ||
      source.password
    )
      return fail(502);
    const result = await fetch(source, {
      cache: "no-store",
      redirect: "error",
      signal: req.signal,
    });
    if (result.status !== 200 || !result.body) return fail(502);
    const fallback = name.replace(/[^A-Za-z0-9 ._()-]/g, "_");
    const encoded = encodeURIComponent(name).replace(/'/g, "%27");
    return new Response(result.body, {
      headers: {
        ...headers,
        "Content-Disposition":
          'attachment; filename="' + fallback + "\"; filename*=UTF-8''" + encoded,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(size),
      },
    });
  } catch {
    return fail(502);
  }
}
