import { z } from "zod";

const count = z.number().int().nonnegative().safe();
const day = z.iso.date();
const site = z.string().regex(/^[a-z0-9-]{1,70}$/);
const label = z.string().trim().min(1).max(128);
export const batch = z
  .object({
    web: z.array(z.tuple([day, site, count, count, count, count, count, count])).max(1500),
    reports: z.array(z.tuple([day, label, label, z.number().finite()])).max(500),
  })
  .strict()
  .refine((v) => v.web.length + v.reports.length > 0);

export const reach = z.object({
  today: day,
  trend: z.array(z.object({ day, requests: count, home: count })),
  web: z.array(
    z.object({
      site,
      requests: count,
      home: count,
      google: count,
      openai: count,
      bing: count,
      perplexity: count,
      days: count,
      latest: day,
    }),
  ),
  events: z.array(z.object({ site, kind: label, channel: label, hits: count })),
  reports: z.array(z.object({ day, source: label, label, value: z.number() })),
});

export const sites = new Map<string, string>();
for (const [project, hosts] of Object.entries({
  masteringcardiology: ["masteringcardiology.com", "masteringcardiogy.com"],
  "master-the-nremt": ["masterthenremt.com", "certivoems.com"],
  "the-resuscitationist": ["theresuscitationist.com"],
  "scrubs-and-shears": ["scrubsandshears.com"],
  captivate: ["captivate.axtevi.com", "axtevi.com"],
  rise: ["riseswfl.com", "hvac.riseswfl.com"],
  certivo: ["certivo.tools", "ems.certivo.tools", "nursing.certivo.tools"],
  proficiencyai: ["proviciency.com", "proficiencyai.net"],
  "the-ai-signal": ["the-ai-signal-three.vercel.app"],
  "the-239": ["the-239.vercel.app"],
})) {
  for (const host of hosts) {
    sites.set("https://" + host, project);
    sites.set("https://www." + host, project);
  }
}
export const pulse = z
  .object({
    channel: z.enum([
      "google",
      "bing",
      "chatgpt",
      "perplexity",
      "gemini",
      "claude",
      "social",
      "youtube",
      "owned",
      "direct",
      "referral",
      "chatgpt_paid",
    ]),
    kind: z.enum([
      "view",
      "engaged",
      "amazon",
      "lulu",
      "play",
      "listen60",
      "signup",
      "download",
      "pricing",
      "study",
      "quiz_start",
      "quiz_complete",
      "referral_click",
    ]),
  })
  .strict();
