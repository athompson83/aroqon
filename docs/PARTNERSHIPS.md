# Private Partnerships inbox

Brand inquiries go to the owner-only `/partnerships` screen. The approved
public gateway continues to send the separate inbox email; this service only
stores the inquiry and never sends messages. User-submitted content is displayed
as text, not HTML or Markdown. Keep all contact details, messages, and notes out
of monitor payloads, reports, analytics, logs, and public pages.

## Gateway contract

- Use `POST https://hq.aroqon.com/api/partnership-inquiries` with
  `Content-Type: application/json` and `Authorization: Bearer <dedicated token>`.
- Set the same independent 32+ character `HQ_PARTNERSHIP_INGEST_TOKEN` only in
  the HQ and trusted gateway server environments. Do not reuse `HQ_INGEST_TOKEN`
  or `HQ_DB_KEY`. No token is exposed to a browser; use the gateway's existing
  source allowlist, bot checks, and rate limits before calling HQ.
- Send exactly `{ submissionId, source, name, company, email, message }` after
  validating at the gateway. Use a UUID generated for a logical submission,
  and persist the same ID, source and payload on retry. The bounded source
  format is a lowercase hyphenated site slug, e.g. `the-resuscitationist`.
  Name (120), company (160), email (254), and message (4,000) are required and
  bounded. HQ stamps the receipt from its own clock. No other form or server
  data should be forwarded.
- `201 {"ok":true,"duplicate":false}`: created. `200 {"ok":true,"duplicate":true}`:
  an identical normalized replay for the same source and submission ID.
  `409`: same source and ID with different content; do not retry it. `401`:
  wrong credential. `400`, `413`, `415`, and `422`: invalid request; do not
  retry unchanged. `503`: fail closed; retry the same request on the gateway's
  existing delivery mechanism. Neither success nor failure returns private
  contact data. Gateway-to-HQ deduplication is separate from email delivery.
- Do not report a form submission as written to HQ when this API fails.
  Never omit email already requested as a result; preserve independent delivery
  status and avoid duplicate emails on retry.

## Launch checklist

1. Confirm the canonical project, existing owner login, and exact Data Foundry
   Supabase workspace `fgxinxaqkwoqyywdgobs`. Have its authorized owner apply the
   new migration after review. Do not ship lead data to another workspace.
2. Configure the dedicated credential through a secure deployment secret
   workflow. Do not run the gateway with a preview or production credential
   in public frontend code.
3. Deploy approved HQ and gateway revisions. Before enabling forwarding of
   real submissions, use synthetic test data to verify a signed-out browser
   cannot access the page/mutations; owner can read and edit; arbitrary
   callers cannot ingest; and repeated delivery creates one private inquiry.
   Perform a separately approved email test for the email flow, never using
   a real lead or contacting anyone outside the approved recipient.
4. Keep the existing analytics and KPI endpoint separate. Rollback starts by
   pausing HQ forwarding in the gateway while keeping authorized email delivery;
   do not drop inquiry records or copy them to another service during rollback.

## Outbound sponsorships

Owner-only outreach is separate from website inquiries. The import on
`/partnerships#outreach` accepts a JSON array matching `seed` in
`src/lib/outreach.ts` with revision zero. Import skips existing IDs, companies
and nonempty email addresses. Never put real contacts or conversations in
this repository. Apply the partner outreach migration in the HQ database.

The scheduled assistant checks the source conversations before contacting
a prospect. Only reserve a due record after checking all relevant channels.
Confirm a successful reservation and recheck the thread before sending.
HQ does not send from its forms. Log a verified follow-up on its original
channel that same Eastern day. A second follow-up is due nine calendar days
later, moved to Monday if on a weekend. Proposals get one follow-up in total.
Any reply, opt-out or failed delivery cancels the due date. If a send is
uncertain leave it reserved or paused for manual reconciliation. Do not
restart an uncertain send. Updates use the last read revision to prevent
two agents from reserving the same record.

### Working a lead

The private Partnerships page opens in Table view. Choose a card to update its
stage, next step, private notes and personal reminder. Kanban view uses the same
records. A link ending in `#prospect-<id>` opens that lead for the owner.
Use Personal reminders or Due for review to see what needs attention in
Eastern time. Clear the reminder when the task is complete or move it to a
new date. Declining, closing or opting out removes the reminder.

The optional `review` and `nextStep` fields live in the existing private
record. A personal reminder is independent of `due`, the automated follow-up
date. It never reserves or sends a message. Recording a reply stops automatic
outreach and keeps any personal reminder for review. The automation must
only use the automatic follow-up field and the normal eligibility checks.

### Table and meeting briefs

The table opens first. Group by stage, next date or channel, sort within
groups, and select the company to drill into Brief, Conversation and Tracking.
Status saves on selection. Change a personal date and leave the field to save.
Use the Tracking tab for full edits. Meeting set records a confirmed discussion.
Booked is for an agreed sponsorship. Both leave automatic follow-ups off.

Use Edit meeting brief under Tracking to record sourced preparation in the
owner-only record. Start section headings with `## ` and place individual HTTPS
links on separate lines. Confirm business identity, record the research date
and distinguish public claims, messages and proposed next steps.

### Updating several prospects

Select rows individually, use the checkbox beside an expanded group, or use
Select visible for all editable rows in the expanded groups. Filtering,
collapsing a group or receiving a newer revision drops affected rows from the
selection. Opted-out and in-progress prospects are locked.

Use Edit selected to change stage, personal reminder or next step for up to
500 prospects. Review the selected companies and any changes to existing
schedules before applying. The editor never starts outreach. Moving away
from Contacted or Proposal cancels automatic follow-ups. Closing or declining
a prospect clears personal reminders. Each save checks the original revision
independently. Review any skipped or unconfirmed companies before retrying.

### Calendar

Use `/partnerships#calendar` to open the monthly schedule. All dates use Eastern
time. The counts above the month include all dates for the current filters.
Select a type to jump to its next date, or select a day to see the agenda.
Open a prospect from the agenda to review its brief, conversation or tracking.

Use Schedule a prospect to fill in a date for an active lead. Confirm the
details with Save tracking. Each prospect can hold a personal reminder, a
meeting with an optional end time, and the existing automatic follow-up.
Changing a meeting or reminder alone leaves outreach eligibility and the
automatic follow-up date unchanged. Meeting dates are never inferred from
a lead stage, reminder, follow-up date or note.

### Primary Google Calendar

A private Google Apps Script checks the primary calendar on event changes.
Saving an HQ meeting or adding a missing email sends a signed wake request
after the save. The script also checks every 10 minutes. The hourly
Partnerships workflow is the fallback when the live connection is unavailable.
The inbox workflow still owns confirmed invitations. It can pass the agreed
Eastern meeting as `schedule` together with `reserve` in the owner form to
reserve an invitation before any private event can be generated.

For setup, apply both calendar migrations and install the files in `google/`
in a standalone Apps Script project belonging to the HQ owner. Under
/partnerships/sync → Connection setup, copy the pairing key directly to the
script property `HQ_KEY`. Never store it in source or logs. Authorize and run
`install` once. Deploy the signed POST receiver as a web app running under
the deploying owner. It accepts only authenticated wake requests, takes no
calendar instructions from the caller and returns no data. Save the /exec
URL in HQ. HQ verifies a signed round trip before enabling that endpoint.
Disconnect in HQ to invalidate the pairing. Remove the two Apps Script
triggers and retire the deployment when decommissioning.

The owner dashboard and calendar worker use the same revision-checked
outreach records. A partial unique index protects event IDs. The private
record stores the last matched time, event URL and ID, previous IDs and any
pending reservation. Normal edits preserve the link and imports cannot set it.
HQ does not store Google tokens. The directory is restricted to scheduling
fields. Unrelated attendees and event descriptions stay in Google.

- Any title works when a non-owner organizer or guest has the exact
  contact email of a single prospect. Matching ignores case and surrounding
  spaces. It does not infer aliases. Add missing email addresses in Tracking.
  With no email match the optional owner title `Partnership: Company Name`
  still works. Linked events follow their existing ID.
- A new HQ meeting defaults to 20 minutes and creates a private event without
  guests. A reschedule of an existing hosted meeting changes only its times
  and notifies existing guests. Never add guests during ordinary sync.
- HQ tracks one current meeting per active prospect. A separate later meeting
  retires the completed ID after verifying the prior Google event. Clearing
  a meeting pauses sync and keeps the Google event. Missing, canceled,
  recurring, all-day, overnight and ambiguous events require review.
- Read the current revision and verified Google record before reconciliation.
  Match the primary calendar and the exact prospect. Compare the last matched
  instants against both sides. Equal times require no repeat write. Conflicting
  changes require review. Only a fresh, successful reservation permits one
  Google write. Use the returned opaque HQ marker for new events. Read back
  the event and reconcile its ID with the latest revision. A timeout leaves
  the reservation in place. Never create again on a missing response.
- If access fails, reconnect the affected account and reconcile before any
  write. The sync page reports links and pending changes. A link records
  the last successful comparison and does not attest to a live Google session.
