-- Reuse the existing short-lived outcome receipts and their deletion schedule.
alter table hq.nremt_receipts
  add column if not exists notes_topic text,
  add column if not exists notes_match text,
  add column if not exists notes_paid text;
create unique index if not exists nremt_note_checkout on hq.nremt_receipts(notes_match)
  where notes_match is not null;

create or replace function hq.notes_increment(topic text, metric text)
returns void language plpgsql set search_path='' as $$
declare
  d date := (now() at time zone 'America/New_York')::date;
  src text := 'Field Notes · ' || upper(topic);
begin
  perform pg_catalog.pg_advisory_xact_lock(270102,1);
  insert into hq.reach_reports as t(day,source,label,value,updated)
    values(d,src,metric || ' daily',1,now())
    on conflict(day,source,label) do update set value=t.value+1,updated=now();
  insert into hq.reach_reports(day,source,label,value,updated)
    select d,src,metric || ' lifetime',sum(value),now() from hq.reach_reports
      where source=src and label=metric || ' daily'
    on conflict(day,source,label) do update set value=excluded.value,updated=now();
end $$;
revoke all on function hq.notes_increment(text,text) from public,anon,authenticated;

create or replace function public.hq_notes_conversion(p_key text,p_stage text,p_receipt text,p_topic text,p_match text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  n integer := array_position(array['capno','shock','stroke','allergy','acs','glucose','asthma','opioid','cpr'],p_topic);
begin
  perform hq.assert_key(p_key);
  if n is null or now()<timestamptz '2027-01-06 15:00:00+00'+(n-1)*interval '7 days'
    or p_stage is null or p_stage not in ('account','checkout')
    or p_receipt is null or p_receipt !~ '^[0-9a-f]{64}$'
    or (p_stage='account' and p_match is not null)
    or (p_stage='checkout' and (p_match is null or p_match !~ '^[0-9a-f]{64}$'))
    then return false; end if;
  update hq.nremt_receipts set notes_topic=p_topic,notes_match=p_match
   where receipt=p_receipt and notes_topic is null and expires >= (now() at time zone 'America/New_York')::date;
  if found then
    perform hq.notes_increment(p_topic,case p_stage when 'account' then 'Registrations' else 'Checkouts' end);
  end if;
  return true;
end $$;
revoke all on function public.hq_notes_conversion(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.hq_notes_conversion(text,text,text,text,text) to anon;

-- Owner SQL only. Supply digests of verified paid live sessions only, never raw IDs.
create or replace function hq.notes_settle(p_monthly text[],p_pass text[])
returns integer language plpgsql set search_path='' as $$
declare r record; changed integer:=0;
begin
  if p_monthly is null or p_pass is null or p_monthly && p_pass or exists(
    select from unnest(p_monthly || p_pass) x where x is null or x !~ '^[0-9a-f]{64}$'
  ) then raise exception 'Invalid settlement input'; end if;
  perform pg_catalog.pg_advisory_xact_lock(270102,1);
  for r in update hq.nremt_receipts set notes_paid=case when notes_match=any(p_monthly) then 'Monthly' else 'Pass' end
    where notes_topic is not null and notes_paid is null and notes_match=any(p_monthly || p_pass)
      and expires >= (now() at time zone 'America/New_York')::date
    returning notes_topic,notes_paid
  loop
    perform hq.notes_increment(r.notes_topic,r.notes_paid);
    perform hq.notes_increment(r.notes_topic,'Paid');
    changed:=changed+1;
  end loop;
  return changed;
end $$;
revoke all on function hq.notes_settle(text[],text[]) from public,anon,authenticated;
