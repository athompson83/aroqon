# Co-Founder operating manual

The Co-Founder agent (`.claude/agents/co-founder.md`) runs the business side of
the portfolio. Its state lives in Postgres and is shown at **Aroqon HQ**, the
Next.js app in this repository.

## Where things are

| Thing            | Where                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| Agent definition | `.claude/agents/co-founder.md`                                                                 |
| State            | `hq` schema in the Supabase project `fgxinxaqkwoqyywdgobs` (the Aroqon / Data Foundry project) |
| Schema source    | `supabase/migrations/20260927160000_hq_cofounder.sql`                                          |
| Dashboard        | this repo, Vercel project `aroqon`, `https://hq.aroqon.com`                                    |
| Mail             | Resend: received and sent mail, read live by the dashboard                                     |

## Security model

- `hq` is not exposed through the Supabase REST API. Its tables have RLS
  on, and every client privilege is revoked.
- The dashboard reaches it only through four `SECURITY DEFINER` functions
  (`public.hq_dashboard`, `hq_task_save`, `hq_triage_save`,
  `hq_consume_nonce`). Each one first checks a 256-bit gateway key against
  a bcrypt hash in `hq.gateway_keys`. The key exists only in the Vercel
  environment (`HQ_DB_KEY`). To rotate it, insert a new hash, deploy the new
  key, then set `revoked_at` on the old row.
- The owner signs in with a one-time emailed link. It is HMAC-signed, expires
  after 15 minutes, and cannot be used twice because its nonce is consumed in
  `hq.login_nonces`. It sets a 30-day httpOnly session cookie. Only
  `HQ_OWNER_EMAIL` can sign in. The form gives the same answer for every
  address, so it does not reveal whose HQ it is.
- Email HTML is rendered in a sandboxed iframe that allows popups and
  nothing else. Its links open in a new tab, but it can't run scripts or
  reach HQ's origin. In plain-text email only `http(s)` and `mailto` links
  are clickable (`src/lib/linkify.ts`).
- The Co-Founder writes with the Supabase `execute_sql` tool, which
  connects as the database owner. That path needs no gateway key.

## Tables

| Table             | Key                    | Notes                                                                                                                                        |
| ----------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `hq.projects`     | `slug`                 | `stage` idea/build/beta/live/paused/retired · `health` green/yellow/red/unknown · `focus`, `next_milestone`                                  |
| `hq.tasks`        | `id`                   | `owner` owner/cofounder/agent · `priority` p0–p3 · `status` open/doing/blocked/done/dropped · `due_on`, `source`, `source_url`, `created_by` |
| `hq.agents`       | `id`                   | `status` on_track/drifting/blocked/idle/unknown · `mission`, `last_activity`, `last_activity_at`, `evidence_url`                             |
| `hq.metrics`      | append-only            | `metric`, `project_slug` (null = portfolio), `value`, `unit` usd/pct/null, `source`, `as_of`                                                 |
| `hq.briefs`       | `id`                   | `kind` daily/weekly/adhoc · `headline` · `body_md`                                                                                           |
| `hq.email_triage` | `email_id` (Resend id) | `direction`, `category`, `priority` urgent/normal/low, `summary`, `action`, `task_id`, `handled`                                             |

Project slugs: `data-foundry`, `captivate`, `certivo`, `proficiencyai`,
`itemgen`, `catengine`, `mastery-mindset`, `kynomy`, `rise`.

Monitors and Codex write through `hq.report`, `hq.signal` and
`hq.resolve_missing`, or over HTTP. `docs/INGEST.md` has the contract and the
automatic clean-up rules.

## Standard metric names

Use these names so that each series lines up over time. Add new names here
before you use them.

| Metric                 | Unit  | Source                                                                  |
| ---------------------- | ----- | ----------------------------------------------------------------------- |
| `open_prs`             | count | GitHub, per project                                                     |
| `failing_prs`          | count | GitHub: open PRs whose latest checks are red                            |
| `stale_prs`            | count | GitHub: open more than 2 days with no activity                          |
| `merged_prs_7d`        | count | GitHub                                                                  |
| `open_issues`          | count | GitHub                                                                  |
| `prod_deploy_ok`       | 1/0   | Vercel: the latest production deployment is READY                       |
| `mrr`                  | usd   | Stripe, per product where it can be attributed, otherwise the portfolio |
| `revenue_30d`          | usd   | Stripe                                                                  |
| `active_subscriptions` | count | Stripe                                                                  |
| `emails_sent_7d`       | count | Resend                                                                  |
| `email_bounces_7d`     | count | Resend                                                                  |
| `alerts_7d`            | count | Resend (received mail in the Alerts category)                           |
| `leads_7d`             | count | Supabase (e.g. `rise_leads`)                                            |

### Podcast platform clicks

The private Analytics page uses the existing daily audience reports for The
Resuscitationist. The key after the day prefix is `podcast <show> <platform>`.
Only allowlisted destinations and the two show names are accepted. Counts
measure outbound clicks, including repeat clicks. Exclude shares, book
links, player starts, channel subscriptions and Handoff waiting rooms.
Use the Eastern date and the same completed-day windows as Human Traffic.
Keep site request logs separate to avoid counting these clicks twice.

### Episode performance

Use the owner Analytics daily totals import with the Eastern reading date,
source `Episode · Hotwash · S1E1` or `Episode · Handoff · S1E1` with actual
season and episode numbers. Import `Title | <published title>` with the
Eastern publication date as YYYYMMDD, then one numeric reading per label
`Platform | Metric | Period` using the allowed metrics and windows in
`src/lib/episode-analytics.ts`. Example labels include
`beehiiv | Downloads | Lifetime`, `Chrome | RSS downloads | Lifetime`,
`Spotify | Plays | Lifetime`, `Amazon Music | Listeners | 7 days` and
`YouTube | Views | Lifetime`. Do not combine host and client counts or
overlapping periods. Never infer downloads from a click, plays from a
download or listener counts from views. Import only published episodes
with verified numbers. Show unavailable values as missing. The separate
website counter uses daily `listen60 hotwash S1E1` audience keys for
60 seconds of unmuted playback per page load per episode.

#### Apple Podcasts Connect

Use the Episodes table for each verified show. Preserve the selected
reporting period. Store Average consumption in percentage points, including
values over 100. Use beehiiv app attribution only for RSS downloads.
Record the last verified connection state separately under source
`Episode · Hotwash · Apple Podcasts` or `Episode · Handoff · Apple Podcasts`,
label `Access`. Codes are 1 for an unclaimed listing, 2 for pending
verification, 3 for an explicit reporting threshold message, 4 for
available episode analytics, 5 for sign-in required and 6 for confirmed
access while waiting for data. These codes never represent audience counts.

## Live updates

The interactive queues and Overview check every 20 seconds while visible.
Analytics, Apps, Affiliates, YouTube and Reports check every two minutes.
Returning to a tab requests an update. Closely spaced events are combined
and pending refreshes do not overlap. A task the Co-Founder or an agent moves shows up
without a reload. On the To-do board your own status, priority and owner
changes show immediately, before the server confirms them. When a task
linked to an email (`hq.email_triage.task_id`) is marked done, that email is
marked handled (trigger `tasks_done_handles_email`).

## Email organisation

Mail is filed by `src/lib/mail-organize.ts`, and a triage row always
overrides it. The Co-Founder writes triage rows. The owner writes them too,
from the Mail view, by re-filing a message or marking it handled.

| Category  | Rule                                                                                                                          |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Alerts    | Subject names a failure, error, backup or outage, or the mail was sent to an `alerts@` address. Urgent when something failed. |
| Auth      | Password resets, verification codes and sign-in links. Low priority.                                                          |
| Billing   | Invoices, receipts, payments and subscriptions.                                                                               |
| Customers | A person on an outside domain writing to one of ours. Urgent until handled.                                                   |
| Product   | Automated mail from our own domains.                                                                                          |
| Other     | Everything else.                                                                                                              |

Our domains map to projects in `PROJECT_DOMAINS`. The business switcher uses
`/mail?brand=rise`, `proficiencyai`, `axtevi` or `certivo`. The Axtevi view includes
both Captivate and Kynomy. Each product keeps its own reply identity. Compose
uses the addresses in `src/lib/mail-brands.ts` plus any configured
`HQ_MAIL_SENDERS`. ProficiencyAI sends from `mail.proviciency.com`.

The received envelope determines the reply project. A billing notice
addressed to Rise can also appear in a related business view, but that
does not change its reply address. Forwarding copies appear separately.
The first page covers up to 100 messages in each direction. Load older
pages to expand search and folder counts. A task created in Mail stores
a relative message link in its detail for navigation. Re-file and mark
handled in Mail independently of task status.

Operations shows dated HQ snapshots where available. The external owner
console links use their own authentication. Mail does not change billing,
import separate support databases or read personal Gmail.

## Dashboard environment (Vercel project `aroqon`)

`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `HQ_DB_KEY`, `HQ_SESSION_SECRET`,
`HQ_OWNER_EMAIL`, `HQ_SIGNIN_FROM`, `HQ_BASE_URL`, `RESEND_API_KEY`.
`src/lib/env.ts` validates them the first time the app needs them.

## YouTube channel reviews

The owner-only YouTube page uses the standard HQ report and metric ingestion service with source `youtube`. Submit one 28-day snapshot per review, dated to the last complete Studio day. Compare overlapping windows, never sum them. The reports screen keeps the review narrative.

| Metric                                                                                | Unit         | Scope                                                                           |
| ------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------- |
| youtube.views_28d, youtube.hours_28d, youtube.net_28d                                 | count        | Studio views, hours, net subscribers                                            |
| youtube.revenue_28d, youtube.watch_28d, youtube.education_28d, youtube.shorts_28d     | usd          | Estimated total, watch page, Player for Education, Shorts feed                  |
| youtube.ctr_28d, youtube.stayed_28d, youtube.regular_28d                              | pct          | Video CTR, Shorts stayed, regular audience. Stored as ratios                    |
| youtube.visits_28d, youtube.registrations_28d, youtube.sales_28d, youtube.siteusd_28d | count or usd | Only supported, attributable YouTube conversions. Leave absent when unavailable |

Amazon commissions use the existing monthly affiliate records. Never add them to the Studio estimate. Use a per-video YouTube campaign tag and a matched order record for web sales.

## Private partnership files

The Files tab on a prospect or inbound website inquiry reads from the HQ private
Vercel Blob store. Connect a private store with `BLOB_READ_WRITE_TOKEN` in the
server environment. Never use a public store or a `NEXT_PUBLIC_` token. Files
belong under `leads/<prospect id>/<filename>` or `inquiries/<inquiry uuid>/<filename>`.
Use the stable record ID, even if the company name changes. Only the signed-in
owner can list, stream and download files through `/api/lead-files`. The upload
endpoint issues a short-lived, path-specific client grant for files up to
250 MiB. Existing objects cannot be overwritten through HQ. Upload a new version
under a different filename. Keep campaign assets out of Git.

To open the Files tab directly, append `/files` to the prospect fragment,
for example `/partnerships#prospect-example/files`. The link requires HQ login.
Adding files does not send email or change the lead's stage, notes or schedule.

## Account files

`/files` combines private HQ uploads, partnership files, email drafts and
available Resend attachments. The `brand` query matches Mail. Files are
grouped by business and individual mailbox. The owner can upload multiple
files, select up to 100 at a time, assign an account and a folder, and edit
an individual display name. Files with unresolved ownership are in Needs
review. A display name or folder change never breaks an existing lead,
draft or attachment link. File IDs refer to the original object. Changes
to account labels do not grant access to another person.

Account uploads use `accounts/<sender>/<filename>`. They use the same private
single-path grants as lead files. Mail attachments are listed by metadata.
Sent mail scans use private checkpoints in `file-organization/sent.json` and
resume while Files is open. Automatic forwarding copies are skipped. Email
attachments remain subject to provider retention. The Email file action
creates a draft with a blank recipient. Only attached files within the
24 MB compose limit qualify. The original object stays in place.

### Subfolders

Open a business and drill down through the folder cards. Each count includes
descendants. The breadcrumb opens a parent and List all files includes every
file below that location. Search and source filters also include subfolders.
Select files and use Move to folder or enter a path such as
`Partnerships/Example/Proposals`. Create folders up to eight levels deep
for a single mailbox. Upload here assigns new files to the open subfolder.

HQ derives default paths from the account, partner record and file type.
Sent copies can match a lead file by its name and byte count when a single
partner matches in that account. Files share a view while retaining distinct
IDs and download links. Explicit organization always takes priority.
The private index stores user-defined folders and labels under the same
revision check. Renaming a file or changing its folder never changes the
original storage key or email attachment.

## Private business console

The owner-only `/business` route combines explicit portfolio-level finance
readings, active project and priority-task counts, company filing metadata,
and an editable readiness checklist. Missing metrics are not zero or a P&L.
There is no payment, tax filing, state registration, or Stripe mutation.

The company record resides in the existing private Vercel Blob store at
`business-operations/company-v1.json`. Reads distinguish not-found from
storage errors; edits use a strong revision and read-back. Keep the
Florida state document number and dates only; do not enter an EIN, SSN,
account number, secret or other sensitive identity detail in the checklist.
Attach supporting records privately through HQ Files. The Florida annual
report deadline is calculated from the recorded effective year and the
last owner-recorded filed year; confirm official state records before acting.
No migration or new service is required.

### Study links

Analytics → Quiz & referrals tracks the December 28 launch. The public reach handler validates version 5 events against the sending site. The key-protected `hq_study_event` increments only named `study.` counters, separate from sitewide study clicks. No visitor or query data is stored. Read tagged arrivals separately from outbound clicks. Earlier Resuscitationist practice links supply arrivals only. Check direct homepage clicks per 100 homepage loads after 500 direct loads. Compare the existing all-page direct study and engagement measures separately against the previous window.

### MasterTheNREMT conversion funnel

Analytics → NREMT funnel uses Eastern days. Anonymous tab milestones count a homepage visit, first answer, completed set, enrollment and plan clicks once per tab per day. The sample path requires completion before the event. Other paths include existing customers. The dedicated server key accepts only one-way outcome notifications. Count requested email confirmations separately from new verified accounts observed at sign-in within seven days of creation. Nine-day keyed event receipts suppress retries. Never send identifiers, answers, URLs or form contents to HQ.

For reconciled daily checkout totals, upsert all three hq.nremt_daily rows for each fully inspected day with path all and stages stripe_checkout, stripe_monthly and stripe_pass. Use the Axtevi live account and paginate Stripe Checkout sessions by creation date in America/New_York. Count customer checkouts including abandoned sessions. Exclude sandbox and diagnostic sessions, including any with metadata.diagnostic. Deduplicate by session ID before aggregation. Verify all pages before recording zeros. Never finalize an open day. Recheck recent closed dates for late settlements, replacing the three totals together. Keep only aggregate counts in HQ. Require the storefront's NREMT plan and matching client reference and NREMT account metadata. Require a complete, paid, positive-value session for a sale. Count subscriptions separately from 90-day payment sessions. Exclude renewals, free access and unrelated apps. These are gross conversions, not net receipts. Do not add billing returns to Stripe totals. Leave unverified dates missing. The first full post-launch comparison window is December 31, 2026 through January 6, 2027.

### MasterTheNREMT free workspace

Use the same Eastern windows as the landing funnel. Exclude the partial launch day, December 30, from performance comparisons. The first full reference week is December 31 through January 6. Count workspace and finished once per visible free individual study tab per day. Compare and review count once per source per tab per day. Source describes the route into plan comparison. Personal study covers flashcards, performance, practice and other study tools. The lab, Cody, exam, dashboard and session results routes have separate labels.

A keyed checkout receipt links a verified paid return to the same checkout for up to nine days. Only the first attributed checkout and first linked paid return count. Unreturned Stripe sessions have no observed paid return. A source is a reported touchpoint, not evidence of causal lift. These are subsets of the existing sales reports. Never add them to total sales. Review paid monthly returns separately from passes, alongside practice completion and actual checkout volume. Do not infer unique people from tab counts.

### Instagram Field Notes

Analytics → Field Notes reads the latest lifetime snapshots under Field Notes · KEY. Use the exact labels Comments, DMs sent, Visits, PDFs, Registrations, Checkouts, Monthly, Pass and Paid followed by a space and lifetime. Only aggregate visits and PDFs from non-overlapping daily readings. Registration and checkout attribution uses a seven-day first qualifying visit on the same browser. It is independent of the signup request and excludes accounts created before the visit. A first-party code and timestamp expire after seven days. The event has no URL, identity or raw checkout ID.

Apply the Field Notes migration before releasing the HQ receiver. Release HQ before the storefront. Existing receivers ignore the optional headers. Use the existing weekly Stripe reconciliation on closed Eastern days. For each approved session, apply the storefront purchaseId function to the Checkout session ID and compute lowercase SHA-256 of the UTF-8 string notes-v1: followed by that purchaseId. Pass only the corresponding digest arrays to hq.notes_settle(monthly,passes). The one-time match expires with the existing receipt after nine days. Process within that window and report any missed coverage. Payment counters are gross, dated by reconciliation. Do not add return events. Never send raw IDs to HQ. Daily and lifetime conversion readings are maintained by SQL. Missing evidence stays blank.
