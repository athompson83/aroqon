import { list, put } from "@vercel/blob";
const pubs = [
  {
    key: "239",
    name: "The 239",
    host: "the-239.vercel.app",
    segment: "579d4a4b-e038-4f4b-af28-5db4af141d3c",
    floor: 11,
  },
  {
    key: "ai",
    name: "The AI Signal",
    host: "the-ai-signal-three.vercel.app",
    segment: "599ebbb7-e00b-4317-bc61-6105c33502cb",
    floor: 68,
  },
];
const root = "publication-delivery/";
export async function history() {
  const rows = await Promise.all(
    pubs.map(async (p) => {
      const r = await list({ prefix: root + p.key + "/", limit: 40 });
      return r.blobs.map(
        (b) =>
          p.name +
          " · " +
          b.uploadedAt.toISOString().slice(0, 16) +
          " UTC · " +
          b.pathname.split("/").pop()?.slice(14).replaceAll("_", " "),
      );
    }),
  );
  return rows.flatMap((group) => group.slice(0, 6));
}
async function api(path: string, body?: object, key?: string) {
  const result = await fetch("https://api.resend.com/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) throw Error("Resend_" + path.split("/")[0] + "_" + result.status);
  return result.json();
}
async function page(url: string) {
  const r = await fetch(url, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!r.ok) throw Error("site_unavailable");
  return r.text();
}
export async function run(test = false, scheduled = true) {
  if (process.env.VERCEL_ENV !== "production") throw Error("Production only");
  const sample = (await list({ limit: 1 })).blobs[0];
  const access = sample?.url.includes(".public.blob.") ? "public" : "private";
  const write = (path: string) =>
    put(root + path, "1", { access, addRandomSuffix: false, allowOverwrite: false });
  const result: string[] = [];
  for (const p of pubs) {
    let status = "review",
      issue = "unknown";
    try {
      const origin = "https://" + p.host;
      const archive = await page(origin + "/newsletter-archive/");
      const m = archive.match(
        /ISSUE\s+(\d+)\s*\/\s*<time datetime="(\d{4}-\d\d-\d\d)">[^<]+<\/time><\/p>\s*<h2><a href="(\/newsletter-archive\/[a-z0-9-]+\/)">([^<]+)<\/a><\/h2>\s*<p>([^<]+)<\/p>/i,
      );
      if (!m) throw Error("archive_format");
      const [, number, date, path, title, desc] = m;
      issue = String(Number(number));
      const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/New_York" });
      const url = origin + path;
      const html =
        '<div style="max-width:580px;margin:auto;padding:28px;font:18px/1.6 Arial;color:#113f40"><strong>' +
        p.name +
        " · " +
        date +
        '</strong><h1 style="font:36px Georgia">' +
        title +
        "</h1><p>" +
        desc +
        '</p><p><a style="background:#104742;color:white;display:inline-block;padding:12px 20px;border-radius:25px" href="' +
        url +
        "?utm_source=" +
        (test ? "qa" : "newsletter") +
        "&amp;utm_medium=email&amp;utm_campaign=" +
        p.key +
        "-" +
        issue +
        '">Read the full edition →</a></p>';
      const from = p.name + " <newsletters@aroqon.com>";
      const id = p.key + "-" + issue;
      const subject = p.name + " | " + title.replaceAll("&amp;", "&").replaceAll("&#39;", "'");
      const lock = "locks/" + (test ? "qa-" : "live-") + id;
      const contacts = await api("segments/" + p.segment + "/contacts?limit=100");
      if (!Array.isArray(contacts.data)) throw Error("contacts_invalid");
      const count = contacts.data.filter(
        (c: { unsubscribed: boolean }) => c.unsubscribed === false,
      ).length;
      if ((await list({ prefix: root + lock + "/", limit: 1 })).blobs.length)
        status = "duplicate_skipped";
      else if (
        !test &&
        (Number(number) <= p.floor ||
          date <= "2026-12-24" ||
          date > today ||
          Date.parse(today) - Date.parse(date) > 86400000)
      )
        status = "outside_window";
      else if (!test && !count) status = "empty_list";
      else if (!test && contacts.has_more) status = "review_volume";
      else {
        if (!(await page(url)).includes("<h1")) throw Error("article_unavailable");
        if (!test) {
          const prior = await api("broadcasts?limit=100");
          if (
            prior.has_more ||
            prior.data.some(
              (b: { name: string; subject: string }) => b.name === id || b.subject === subject,
            )
          )
            throw Error("review_history");
        }
        await write(lock + "/claimed");
        if (test) {
          const sent = await api(
            "emails",
            {
              from,
              to: ["paramedicine101+newsletter-qa-1224@gmail.com"],
              subject: "[QA " + id + "] " + subject,
              html: html + "Private preview · no subscription created</div>",
            },
            "preview-" + id,
          );
          if (!sent.id) throw Error("verify_preview");
          status = "preview_accepted";
        } else {
          const draft = await api("broadcasts", {
            name: id,
            segment_id: p.segment,
            from,
            subject,
            html:
              html +
              "<p>You subscribed to " +
              p.name +
              '. <a href="{{{RESEND_UNSUBSCRIBE_URL}}}">Unsubscribe</a></p></div>',
          });
          if (!draft.id) throw Error("verify_draft");
          await api("broadcasts/" + draft.id + "/send", {});
          status = "broadcast_queued";
        }
      }
      status += "_" + count + "_eligible";
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      status = "review_" + (/^[a-zA-Z0-9_]{1,50}$/.test(msg) ? msg : "connection_or_lock");
    }
    const label =
      (test ? "QA" : scheduled ? "Scheduled" : "Manual") + "_issue_" + issue + "_" + status;
    result.push(p.key + " " + label);
    await write(p.key + "/" + (9999999999999 - Date.now()) + "-" + label);
  }
  return result;
}
