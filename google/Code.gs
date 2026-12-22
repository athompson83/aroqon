// Set HQ_KEY in Script Properties. Run install once as the calendar owner.
const HQ = "https://hq.aroqon.com/api/partnership-calendar";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FIELDS =
  "id,etag,updated,htmlLink,status,eventType,start,end,summary,description," +
  "organizer(email,self),attendees(email,self,resource,responseStatus),attendeesOmitted," +
  "recurringEventId,recurrence,locked,extendedProperties/private,transparency";

function install() {
  const account = owner_();
  // Check both connections before replacing any of our own triggers.
  directory_();
  Calendar.Events.list("primary", { maxResults: 1, fields: "items(id)" });
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "syncPartnerships")
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("syncPartnerships").forUserCalendar(account).onEventUpdated().create();
  ScriptApp.newTrigger("syncPartnerships").timeBased().everyMinutes(10).create();
  syncPartnerships();
}

function owner_() {
  const account = Session.getEffectiveUser().getEmail().trim().toLowerCase();
  if (!account) throw Error("Calendar owner unavailable");
  return account;
}

function mac_(purpose, msg) {
  const key = PropertiesService.getScriptProperties().getProperty("HQ_KEY");
  if (!key || key.length < 32) throw Error("Set HQ_KEY in Script Properties");
  const input = [purpose, msg.ts, msg.nonce, msg.body].join("\n");
  return Utilities.computeHmacSha256Signature(input, key, Utilities.Charset.UTF_8)
    .map((b) => ("0" + (b & 255).toString(16)).slice(-2))
    .join("");
}

function api_(request) {
  const msg = {
    ts: Date.now(),
    nonce: Utilities.getUuid(),
    body: JSON.stringify({ ...request, account: owner_() }),
  };
  msg.mac = mac_("hq-v1", msg);
  const result = UrlFetchApp.fetch(HQ, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(msg),
    followRedirects: false,
    muteHttpExceptions: true,
  });
  if (result.getResponseCode() !== 200) throw Error("HQ request failed");
  return JSON.parse(result.getContentText());
}

function directory_() {
  const leads = api_({ op: "directory" }).leads;
  if (!Array.isArray(leads)) throw Error("Directory unavailable");
  return leads;
}

// A valid POST can only request a comparison. No public input selects an
// account, lead, calendar, event or operation. Never return any records.
function doPost(e) {
  try {
    const raw = e.postData.contents;
    if (raw.length < 512) {
      const m = JSON.parse(raw);
      if (
        m.body === "wake" &&
        Number.isSafeInteger(m.ts) &&
        Math.abs(Date.now() - m.ts) <= 90000 &&
        typeof m.nonce === "string" &&
        UUID.test(m.nonce) &&
        /^[0-9a-f]{64}$/.test(m.mac)
      ) {
        const expected = mac_("wake-v1", m);
        let difference = 0;
        for (let i = 0; i < 64; i++) difference |= expected.charCodeAt(i) ^ m.mac.charCodeAt(i);
        if (!difference) run_(m.nonce);
      }
    }
  } catch (_) {
    /* The backstop handles missed wake-ups. */
  }
  return ContentService.createTextOutput("");
}

function syncPartnerships() {
  try {
    run_();
  } catch (_) {
    throw Error("Calendar sync unavailable. Check the connections.");
  }
}

function run_(nonce) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    if (nonce) {
      const cache = CacheService.getScriptCache();
      if (cache.get(nonce)) return;
      cache.put(nonce, "used", 200);
    }
    const leads = directory_();
    const held = new Set();
    const assigned = discover_(leads, held);
    for (const lead of leads) {
      if (!lead.active || held.has(lead.id)) continue;
      const ids = assigned.get(lead.id);
      if (lead.eventId) ids.add(lead.eventId);
      if (!ids.size && !lead.slot && !lead.pending) continue;
      try {
        if (ids.size > 2 || !syncLead_(lead, leads, Array.from(ids))) held.add(lead.id);
      } catch (_) {
        held.add(lead.id);
      }
    }
    api_({ op: "complete", wake: nonce, held: Array.from(held) });
  } finally {
    lock.releaseLock();
  }
}

function list_(start, end, visit) {
  let pageToken;
  do {
    const page = Calendar.Events.list("primary", {
      timeMin: start,
      timeMax: end,
      singleEvents: true,
      maxResults: 1000,
      fields: "nextPageToken,items(" + FIELDS + ")",
      ...(pageToken ? { pageToken } : {}),
    });
    (page.items || []).forEach(visit);
    pageToken = page.nextPageToken;
  } while (pageToken);
}

function marker_(e) {
  const key =
    e.extendedProperties?.private?.hqKey ||
    (e.description || "").match(/\bHQ-([0-9a-f-]{36})\b/i)?.[1];
  return key && UUID.test(key) ? key.toLowerCase() : undefined;
}

function parties_(e) {
  const guests = e.attendees || [];
  const declined = new Set(
    guests
      .filter((p) => p.resource || p.self || p.responseStatus === "declined")
      .map((p) => (p.email || "").trim().toLowerCase()),
  );
  const emails = [...guests, e.organizer || {}]
    .filter((p) => p.email && !p.self && !p.resource)
    .map((p) => p.email.trim().toLowerCase())
    .filter((a) => a && !declined.has(a));
  return new Set(emails);
}

function matches_(e, leads) {
  const linked = leads.find((r) => r.eventId === e.id);
  if (linked) return [linked];
  if (leads.some((r) => (r.previous || []).includes(e.id))) return [];
  const key = marker_(e);
  const emails = parties_(e);
  const exact = leads.filter(
    (r) => (key && r.pending === key) || (r.email && emails.has(r.email.trim().toLowerCase())),
  );
  if (exact.length) return exact;
  const clean = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const title = clean(e.summary || "");
  const tag = /^partnerships?\s*:\s*(.+)$/.exec(title);
  return leads.filter((r) => {
    const company = clean(r.company);
    if (tag) return e.organizer?.self && tag[1] === company;
    return (
      r.slot &&
      Date.parse(e.start?.dateTime) === Date.parse(r.slot.start) &&
      (title === company || title.startsWith(company + " ") || title.endsWith(" " + company))
    );
  });
}

// Finish every page before granting a reservation. A moved link is also
// reread directly by ID, including when it falls outside this discovery range.
function discover_(leads, held) {
  const assigned = new Map(leads.map((r) => [r.id, new Set()]));
  const visit = (e) => {
    const matches = matches_(e, leads);
    if (matches.length > 1) matches.filter((r) => r.active).forEach((r) => held.add(r.id));
    else if (matches.length) assigned.get(matches[0].id).add(e.id);
  };
  const now = new Date();
  const until = new Date(now);
  until.setUTCFullYear(now.getUTCFullYear() + 1);
  list_(now.toISOString(), until.toISOString(), visit);
  for (const r of leads) {
    if (r.active && r.slot && Date.parse(r.slot.end) > +until)
      list_(r.slot.start, r.slot.end, visit);
  }
  return assigned;
}

function read_(id) {
  return Calendar.Events.get("primary", id, { fields: FIELDS });
}

function record_(e, leads) {
  if (
    e.status !== "confirmed" ||
    e.recurringEventId ||
    e.recurrence ||
    e.attendeesOmitted ||
    (e.eventType && e.eventType !== "default") ||
    !e.start?.dateTime ||
    !e.end?.dateTime ||
    (e.attendees || []).some((p) => p.self && p.responseStatus === "declined")
  )
    throw Error("Unsupported event");
  const emails = parties_(e);
  // Only lead addresses go to HQ. Other participants and event notes stay here.
  const participants = leads
    .filter((r) => r.email && emails.has(r.email.trim().toLowerCase()))
    .map((r) => r.email);
  const url = /^https:\/\/(www|calendar)\.google\.com\/calendar\/event\?eid=/.test(e.htmlLink)
    ? e.htmlLink
    : undefined;
  return {
    id: e.id,
    start: e.start.dateTime,
    end: e.end.dateTime,
    updated: e.updated,
    summary: e.summary || "",
    url,
    key: marker_(e),
    status: "confirmed",
    recurring: false,
    owned: !!e.organizer?.self && !e.locked,
    participants,
  };
}

function free_(slot, ignore) {
  let free = true;
  list_(slot.start, slot.end, (e) => {
    if (
      e.id !== ignore &&
      e.status !== "cancelled" &&
      e.transparency !== "transparent" &&
      !(e.attendees || []).some((p) => p.self && p.responseStatus === "declined")
    )
      free = false;
  });
  return free;
}

function syncLead_(lead, leads, ids) {
  const originals = ids.map(read_);
  const events = originals.map((e) => {
    const matches = matches_(e, leads);
    if (matches.length !== 1 || matches[0].id !== lead.id) throw Error("Event changed");
    return record_(e, leads);
  });
  const slot = lead.slot;
  const reserve =
    !!slot &&
    !lead.pending &&
    Date.parse(slot.start) > Date.now() &&
    !events.some(
      (e) =>
        Date.parse(e.start) === Date.parse(slot.start) &&
        Date.parse(e.end) === Date.parse(slot.end),
    ) &&
    free_(slot, lead.eventId);
  const request = { op: "compare", lead: lead.id, revision: lead.revision, events, reserve };
  const plan = api_(request);
  const done = (action) => ["same", "link", "import"].includes(action);
  if (done(plan.action)) return true;
  if (
    !reserve ||
    !["create", "move"].includes(plan.action) ||
    !UUID.test(plan.key) ||
    plan.target?.start !== slot.start ||
    plan.target?.end !== slot.end
  )
    return false;

  // Nothing except this run's fresh reservation authorizes a Google write.
  const current = directory_().find((r) => r.id === lead.id);
  if (
    !current?.active ||
    current.revision !== plan.revision ||
    current.pending !== plan.key ||
    current.slot?.start !== slot.start ||
    current.slot?.end !== slot.end ||
    !free_(slot, lead.eventId)
  )
    return false;
  const times = {
    start: { dateTime: slot.start, timeZone: "America/New_York" },
    end: { dateTime: slot.end, timeZone: "America/New_York" },
  };
  let id;
  if (plan.action === "create") {
    if (current.eventId || plan.eventId) return false;
    id = "hq" + plan.key.replace(/-/g, "").toLowerCase();
    try {
      Calendar.Events.insert(
        {
          ...times,
          id,
          summary: "Partnership: " + lead.company,
          visibility: "private",
          extendedProperties: { private: { hqKey: plan.key } },
        },
        "primary",
        { sendUpdates: "none" },
      );
    } catch (_) {
      /* A lost response is resolved by the same deterministic ID. */
    }
  } else {
    id = plan.eventId;
    if (!id || current.eventId !== id || lead.eventId !== id) return false;
    const before = originals.find((e) => e.id === id);
    const fresh = read_(id);
    if (!before?.etag || fresh.etag !== before.etag || !record_(fresh, leads).owned) return false;
    const guests = (fresh.attendees || []).some((p) => !p.self);
    Calendar.Events.patch(
      times,
      "primary",
      id,
      { sendUpdates: guests ? "all" : "none" },
      { "If-Match": fresh.etag },
    );
  }
  const verified = record_(read_(id), leads);
  if (
    verified.id !== id ||
    (plan.action === "create" && verified.key !== plan.key) ||
    Date.parse(verified.start) !== Date.parse(slot.start) ||
    Date.parse(verified.end) !== Date.parse(slot.end)
  )
    return false;
  const confirm = api_({ ...request, revision: plan.revision, events: [verified], reserve: false });
  return done(confirm.action);
}
