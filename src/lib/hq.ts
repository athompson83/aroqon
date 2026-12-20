import "server-only";
import { env } from "./env";
import { Dashboard, Signal, Task, Triage, type TaskInput } from "./hq-types";

async function rpc(
  fn: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const e = env();
  const res = await fetch(`${e.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: e.SUPABASE_PUBLISHABLE_KEY,
      authorization: `Bearer ${e.SUPABASE_PUBLISHABLE_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ p_key: e.HQ_DB_KEY, ...args }),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      `hq ${fn} failed: ${res.status} ${(await res.text()).slice(0, 200)}`,
    );
  }
  return res.json();
}

export async function loadDashboard(): Promise<Dashboard> {
  return Dashboard.parse(await rpc("hq_dashboard", {}));
}

export async function saveTask(task: TaskInput) {
  return Task.parse(await rpc("hq_task_save", { p_task: task }));
}

export async function saveTriage(triage: {
  email_id: string;
  direction: "received" | "sent";
  category?: string;
  priority?: "urgent" | "normal" | "low";
  handled?: boolean;
}) {
  return Triage.parse(await rpc("hq_triage_save", { p_triage: triage }));
}

export async function consumeNonce(nonce: string): Promise<boolean> {
  return (await rpc("hq_consume_nonce", { p_nonce: nonce })) === true;
}

export async function setSignalStatus(
  id: string,
  status: "open" | "resolved" | "muted",
) {
  return Signal.parse(
    await rpc("hq_signal_set", { p_id: id, p_status: status }),
  );
}

export async function ingest(payload: unknown): Promise<unknown> {
  return rpc("hq_ingest", { p_payload: payload });
}

import { snapshot, type Workspace } from "./affiliates";
export async function affiliateData(change?: {
  revision: number;
  payload: Workspace;
}) {
  return snapshot.parse(
    await rpc(
      "hq_affiliates",
      change ? { p_revision: change.revision, p_payload: change.payload } : {},
    ),
  );
}

import { z } from "zod";
import { rollup } from "./affiliate-events";
export async function recordAffiliateEvent(item: {
  tag: string;
  asin: string;
  kind: string;
}) {
  return z
    .boolean()
    .parse(
      await rpc("hq_record_affiliate", {
        p_tag: item.tag,
        p_asin: item.asin,
        p_kind: item.kind,
      }),
    );
}
export async function affiliateActivity() {
  return rollup.parse(await rpc("hq_affiliate_activity", {}));
}

import { counts } from "./practice";
export async function countPractice(source: string, kind: string) {
  return z
    .boolean()
    .parse(await rpc("hq_practice_count", { p_source: source, p_kind: kind }));
}
export async function practiceReport() {
  return counts.parse(await rpc("hq_practice_report", {}));
}

import { batch, reach } from "./reach";

export async function recordReach(site: string, channel: string, kind: string) {
  return z.boolean().parse(
    await rpc("hq_reach_event", {
      p_site: site,
      p_channel: channel,
      p_kind: kind,
    }),
  );
}

export async function readReach(days: number) {
  return reach.parse(await rpc("hq_reach", { p_days: days }));
}

export async function importReach(input: unknown) {
  const v = batch.parse(input);
  return z.boolean().parse(
    await rpc("hq_reach_import", {
      p_web: v.web,
      p_reports: v.reports,
    }),
  );
}

const geoReport = z.object({
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rows: z
    .array(
      z.object({
        country: z.string().regex(/^[A-Z]{2}$/),
        region: z
          .string()
          .regex(/^[A-Z0-9]{1,3}$/)
          .nullable(),
        band: z
          .number()
          .int()
          .min(20)
          .refine((n) => n % 20 === 0),
      }),
    )
    .max(32),
});

export async function recordGeography(
  site: string,
  country: string,
  region: string | null,
) {
  return z.boolean().parse(
    await rpc("hq_geography_increment", {
      p_site: site,
      p_country: country,
      p_region: region,
    }),
  );
}

export async function readGeography(site: string) {
  return geoReport.parse(
    await rpc("hq_geography_previous_week", { p_site: site }),
  );
}
