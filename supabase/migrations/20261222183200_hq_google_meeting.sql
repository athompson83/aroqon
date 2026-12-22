-- The owner sync action reserves one prospect revision per write.
-- Even two concurrent links on different rows cannot claim one primary calendar event.
create unique index if not exists partner_outreach_google_event
  on hq.partner_outreach ((payload #>> '{google,eventId}'))
  where (payload #>> '{google,eventId}') is not null;
