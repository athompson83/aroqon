-- The page, browser and channel buckets must advance together, even across workers.
create or replace function public.hq_audience_increment(p_key text,p_site text,p_labels jsonb,p_channel text,p_kind text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  d date := (now() at time zone 'America/New_York')::date;
  prefix text := ((d-date '1970-01-01')%32)::text || '|';
begin
  perform hq.assert_key(p_key);
  if p_site is null or p_site not in ('the-resuscitationist','master-the-nremt','masteringcardiology')
     or jsonb_typeof(p_labels) is distinct from 'array' or jsonb_array_length(p_labels)>5
     or exists(select from jsonb_array_elements_text(p_labels) x where x is null or length(x) not between 1 and 108 or x like '%|%')
     then return false; end if;
  if p_kind is null then
    if p_channel is not null or p_site <> 'the-resuscitationist' or jsonb_array_length(p_labels)<>1
       or (p_labels->>0) !~ '^listen60 hotwash S[1-9][0-9]?E[1-9][0-9]{0,3}$' then return false; end if;
  elsif p_channel is null or p_kind not in ('view','engaged','amazon','lulu','signup') then return false;
  elsif not public.hq_reach_event(p_key,p_site,p_channel,p_kind) then return false;
  end if;
  insert into hq.reach_reports as r(day,source,label,value)
    select d,'Audience · '||p_site,prefix||x,1 from jsonb_array_elements_text(p_labels) x order by x
    on conflict(day,source,label) do update set value=r.value+1,updated=now();
  return true;
end;
$$;
revoke all on function public.hq_audience_increment(text,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.hq_audience_increment(text,text,jsonb,text,text) to anon,service_role;

-- Run the normal writers in a subtransaction. Never return from within that block.
create or replace function public.hq_tracking_probe(p_key text,p_site text,p_family text,p_event jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  k text:=p_event->>'kind'; ch text:=p_event->>'channel'; st text:=p_event->>'stage';
  link text:=p_event->>'link'; receipt text:=p_event->>'receipt'; entry text:=p_event->>'entry';
  d date:=(now() at time zone 'America/New_York')::date;
  bucket text:=((d-date '1970-01-01')%32)::text||'|';
  passed boolean:=false;
begin
  perform hq.assert_key(p_key);
  if p_site is null or p_site not in ('the-resuscitationist','master-the-nremt','masteringcardiology')
     or jsonb_typeof(p_event) is distinct from 'object' then return false; end if;
  begin
    if p_family='audience' then
      passed:=public.hq_audience_increment(p_key,p_site,p_event->'labels',ch,k);
      passed:=passed and not exists(
        select from jsonb_array_elements_text(p_event->'labels') x where not exists(
          select from hq.reach_reports where day=d and source='Audience · '||p_site
            and label=bucket||x and value>0));
    elsif p_family='pulse' then
      passed:=public.hq_reach_event(p_key,p_site,ch,k);
    elsif p_family='study' then
      passed:=public.hq_study_event(p_key,p_site,ch,k);
    elsif p_family='show' and p_site='the-resuscitationist' then
      passed:=public.hq_show_click(p_key,p_event->>'show',p_event->>'platform');
    elsif p_family='practice' and p_site='the-resuscitationist' then
      passed:=public.hq_practice_count(p_key,p_event->>'source',k);
    elsif p_family='affiliate' then
      if p_event ? 'placement' then
        passed:=public.hq_record_affiliate_placement(p_key,p_event->>'tag',p_event->>'asin',k,p_event->>'placement');
      else
        passed:=public.hq_record_affiliate(p_key,p_event->>'tag',p_event->>'asin',k);
      end if;
    elsif p_family='free' and p_site='master-the-nremt' then
      passed:=public.hq_nremt_free(p_key,st,entry,null);
    elsif p_family='funnel' and p_site='master-the-nremt' then
      -- A linked payment needs a checkout in this same rollback scope. Never use an existing receipt.
      passed:=not exists(select from hq.nremt_receipts where nremt_receipts.receipt in (p_event->>'receipt',link));
      if passed and link is not null then
        passed:=public.hq_nremt_stage(p_key,'checkout',p_event->>'path',link);
        passed:=passed and public.hq_nremt_free(p_key,'checkout','home',link);
      end if;
      passed:=passed and public.hq_nremt_stage(p_key,st,p_event->>'path',receipt);
      if entry is not null or link is not null then
        passed:=passed and public.hq_nremt_free(p_key,st,entry,coalesce(link,receipt));
        passed:=passed and exists(select from hq.nremt_receipts r where r.receipt=coalesce(link,p_event->>'receipt')
          and r.free_entry=coalesce(entry,'home') and (link is null or r.free_converted));
      end if;
      if receipt is not null then
        passed:=passed and exists(select from hq.nremt_receipts r where r.receipt=p_event->>'receipt');
      end if;
    end if;
    if passed and p_event ? 'campaign' then
      passed:=public.hq_campaign_hit(p_key,p_site,p_event->>'campaign',p_event->>'via',coalesce(p_event->>'original',k));
    end if;
    raise exception using errcode='P8102',message='Discard diagnostic events';
  exception when sqlstate 'P8102' then null;
  end;
  return coalesce(passed,false);
end;
$$;
revoke all on function public.hq_tracking_probe(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.hq_tracking_probe(text,text,text,jsonb) to anon,service_role;

-- One diagnostic summary per property, separate from all business metrics.
create table hq.tracking_checks(
  site text primary key check(site in ('master-the-nremt','masteringcardiology','the-resuscitationist')),
  checked_at timestamptz not null default now(),
  total int not null check(total between 1 and 500),
  failures jsonb not null check(jsonb_typeof(failures)='array' and jsonb_array_length(failures)<=total)
);
alter table hq.tracking_checks enable row level security;
revoke all on hq.tracking_checks from public,anon,authenticated;
create function public.hq_tracking_status(p_key text,p_site text,p_result jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform hq.assert_key(p_key);
  if p_result is not null then
    insert into hq.tracking_checks(site,total,failures)
    values(p_site,(p_result->>'total')::int,p_result->'failures')
    on conflict(site) do update set checked_at=now(),total=excluded.total,failures=excluded.failures;
  end if;
  return (select to_jsonb(t) from hq.tracking_checks t where t.site=p_site);
end;
$$;
revoke all on function public.hq_tracking_status(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.hq_tracking_status(text,text,jsonb) to anon,service_role;
