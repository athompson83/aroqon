import "server-only";
import { env } from "./env";
import {
  partnershipIngestResult,
  partnershipPage,
  partnershipUpdate,
  type PartnershipSubmission,
} from "./partnerships";
import { Dashboard, Signal, Task, Triage, type TaskInput } from "./hq-types";

async function rpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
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
    throw new Error(`hq ${fn} failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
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

const connection = z.strictObject({
  pairing: z.uuid(),
  wake: z.uuid().nullable(),
  deployment: z
    .string()
    .regex(/^[A-Za-z0-9_-]{25,180}$/)
    .nullable(),
  checked_at: z.iso.datetime({ offset: true }).nullable(),
  held: z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)),
});

export async function calendarConnection(
  mode: "read" | "pair" | "endpoint" | "complete" | "disconnect" = "read",
  data: { wake?: string; pairing?: string; deployment?: string; held?: string[] } = {},
) {
  return connection
    .nullable()
    .parse(await rpc("hq_calendar_connection", { p_mode: mode, p_data: data }));
}

export async function setSignalStatus(id: string, status: "open" | "resolved" | "muted") {
  return Signal.parse(await rpc("hq_signal_set", { p_id: id, p_status: status }));
}

export async function ingest(payload: unknown): Promise<unknown> {
  return rpc("hq_ingest", { p_payload: payload });
}

import { snapshot, type Workspace } from "./affiliates";
export async function affiliateData(change?: { revision: number; payload: Workspace }) {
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
  placement?: string;
}) {
  return z.boolean().parse(
    await rpc(item.placement ? "hq_record_affiliate_placement" : "hq_record_affiliate", {
      p_tag: item.tag,
      p_asin: item.asin,
      p_kind: item.kind,
      ...(item.placement ? { p_placement: item.placement } : {}),
    }),
  );
}
export async function affiliateActivity() {
  return rollup.parse(await rpc("hq_affiliate_activity", {}));
}

import { counts } from "./practice";
export async function countPractice(source: string, kind: string) {
  return z.boolean().parse(await rpc("hq_practice_count", { p_source: source, p_kind: kind }));
}
export async function practiceReport() {
  return counts.parse(await rpc("hq_practice_report", {}));
}

import { batch, reach } from "./reach";

export async function recordStudyEvent(site: string, channel: string, kind: string) {
  return z.boolean().parse(
    await rpc("hq_study_event", {
      p_site: site,
      p_channel: channel,
      p_kind: kind,
    }),
  );
}

export async function recordScrubsEvent(
  channel: string,
  kind: string,
  page: string | null,
  gap: number,
) {
  return z
    .boolean()
    .parse(
      await rpc("hq_scrubs_event", { p_channel: channel, p_kind: kind, p_page: page, p_gap: gap }),
    );
}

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

export async function acceptPartnership(input: PartnershipSubmission) {
  return partnershipIngestResult.parse(await rpc("hq_partnership_accept", { p_input: input }));
}

export async function readPartnerships(offset: number) {
  return partnershipPage.parse(await rpc("hq_partnership_list", { p_offset: offset }));
}

export async function updatePartnership(input: unknown) {
  return z
    .boolean()
    .parse(await rpc("hq_partnership_save", { p_input: partnershipUpdate.parse(input) }));
}

export async function countShowClick(show: string, platform: string) {
  return z.boolean().parse(await rpc("hq_show_click", { p_show: show, p_platform: platform }));
}

import { prospect, type Prospect } from "./outreach";
export async function readOutreach() {
  return z.array(prospect).parse(await rpc("hq_outreach_list", {}));
}
export async function writeOutreach(rows: Prospect[]) {
  return z
    .number()
    .int()
    .min(0)
    .max(rows.length)
    .parse(
      await rpc("hq_outreach_write", { p_rows: z.array(prospect).min(1).max(50).parse(rows) }),
    );
}

import { freeRows, funnelRows } from "./nremt-funnel";
export async function addNremtStage(stage: string, path: string, receipt: string | null) {
  return z
    .boolean()
    .parse(await rpc("hq_nremt_stage", { p_stage: stage, p_path: path, p_receipt: receipt }));
}
export async function nremtReport() {
  return funnelRows.parse(await rpc("hq_nremt_report", {}));
}

import { campaignWindow } from "./campaigns";

export async function recordCampaign(site: string, campaign: string, via: string, kind: string) {
  return z.boolean().parse(
    await rpc("hq_campaign_hit", {
      p_site: site,
      p_campaign: campaign,
      p_via: via,
      p_kind: kind,
    }),
  );
}
export async function campaignReport(end: string, days: number) {
  return campaignWindow.parse(await rpc("hq_campaign_window", { p_end: end, p_days: days }));
}

export async function freeReport() {
  return freeRows.parse(await rpc("hq_nremt_free_report", {}));
}
export async function addFreeStep(stage: string, entry: string | null, link: string | null) {
  return z
    .boolean()
    .parse(await rpc("hq_nremt_free", { p_stage: stage, p_entry: entry, p_link: link }));
}

const bookRows = z.array(
  z.object({
    previews: z.number().int().nonnegative().default(0),
    card_clicks: z.number().int().nonnegative().default(0),
    reader_clicks: z.number().int().nonnegative().default(0),
    day: z.iso.date(),
    tag: z.string(),
    asin: z.string(),
    placement: z.string(),
    views: z.number(),
    clicks: z.number(),
    ordered: z.number().nullable(),
    shipped: z.number().nullable(),
    returned: z.number().nullable(),
    cents: z.number().nullable(),
    updated_at: z.string().nullable(),
  }),
);
export async function bookSales(rows?: unknown[]) {
  return bookRows.parse(await rpc("hq_book_sales", { p_rows: rows ?? null }));
}

export async function checkScrubsEvent(event: Record<string, unknown>) {
  return z.boolean().parse(
    await rpc(String(event.tag ?? "").startsWith("ap-") ? "hq_atlas_probe" : "hq_scrubs_probe", {
      p_event: event,
    }),
  );
}

export async function incrementAudience(
  site: string,
  labels: string[],
  channel: string | null = null,
  kind: string | null = null,
) {
  return z.boolean().parse(
    await rpc("hq_audience_increment", {
      p_site: site,
      p_labels: labels,
      p_channel: channel,
      p_kind: kind,
    }),
  );
}

export async function checkTracking(site: string, family: string, event: Record<string, unknown>) {
  return z
    .boolean()
    .parse(await rpc("hq_tracking_probe", { p_site: site, p_family: family, p_event: event }));
}

export async function trackingStatus(site: string, result?: { total: number; failures: string[] }) {
  return z
    .object({
      site: z.literal(site),
      checked_at: z.iso.datetime({ offset: true }),
      total: z.number().int().positive(),
      failures: z.array(z.string()),
    })
    .nullable()
    .parse(await rpc("hq_tracking_status", { p_site: site, p_result: result ?? null }));
}

export async function recordNotesConversion(
  stage: string,
  receipt: string,
  topic: string,
  match: string | null,
) {
  return z.boolean().parse(
    await rpc("hq_notes_conversion", {
      p_stage: stage,
      p_receipt: receipt,
      p_topic: topic,
      p_match: match,
    }),
  );
}
