CREATE OR REPLACE FUNCTION public.hq_scrubs_event(p_key text, p_channel text, p_kind text, p_page text, p_gap integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d date := (now() at time zone 'America/New_York')::date;
  slot text := ((d - date '1970-01-01') % 32)::text || '|';
  labels text[];
begin
  perform hq.assert_key(p_key);
  if p_channel is null or p_channel not in ('google','bing','chatgpt','perplexity','claude','gemini','social','youtube','owned','direct','referral','chatgpt_paid','newsletter')
    or p_kind is null or p_kind not in ('view','engaged','amazon','download','quiz_start','quiz_complete','referral_click')
    or p_gap is null or p_gap not between -1 and 29 then return false; end if;
  if p_kind in ('view','engaged','amazon') and
    (p_page is null or length(p_page)>100 or p_page !~ '^(other|/|/(guide-[a-z-]+|drug-[a-z-]+|notebook|anatomy-coloring-books|study-guides|progress|pharmacology|nclex-practice)[.]html)$')
    then return false; end if;
  if p_kind = 'view' then
    labels := array['views','page '||p_page,'via '||p_channel];
    if p_gap = -1 then labels := array_append(labels,'unknown');
    elsif p_gap > 0 then labels := array_append(labels,'visit '||p_gap::text); end if;
  elsif p_kind = 'engaged' then
    labels := case when p_gap > 0 then array['active '||p_gap::text] else array[]::text[] end;
  else
    labels := array[p_kind];
  end if;
  insert into hq.reach_events as e(day,site,channel,kind)
    values (d,'scrubs-and-shears',case when p_channel='newsletter' then 'owned' else p_channel end,p_kind)
    on conflict (day,site,channel,kind) do update set hits=e.hits+1 where e.hits<100000;
  if not found then return false; end if;
  insert into hq.reach_reports as r(day,source,label,value)
    select d,'Audience · scrubs-and-shears',slot||k,1 from unnest(labels) k order by k
    on conflict (day,source,label) do update set value=r.value+1, updated=now();
  return true;
end;
$function$;

-- Owner diagnostics exercise the real writers. The nested block always aborts.
create or replace function public.hq_scrubs_probe(p_key text, p_event jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  d date := (now() at time zone 'America/New_York')::date;
  b date := (now() at time zone 'America/Los_Angeles')::date;
  k text := p_event->>'kind';
  ch text := p_event->>'channel';
  t text := p_event->>'tag';
  a text := p_event->>'asin';
  pos text := p_event->>'placement';
  bucket text;
  original bigint;
  original_report numeric;
  passed boolean := false;
begin
  perform hq.assert_key(p_key);
  if t is not null then
    if k not in ('view','click') or not exists (
      select 1 from hq.book_routes where site='scrubsandshears.com'
      and tag=t and placement=pos and a=any(skus)
    ) then return false; end if;
  elsif ch is distinct from 'direct' or k is null then return false;
  end if;
  begin
    if t is null then
      bucket := ((d-date '1970-01-01')%32)::text || '|' ||
        case k when 'view' then 'views' when 'engaged' then 'active 29' else k end;
      select coalesce(sum(hits),0) into original from hq.reach_events
        where site='scrubs-and-shears' and day=d and kind=k and channel=ch;
      select coalesce(sum(value),0) into original_report from hq.reach_reports
        where source='Audience · scrubs-and-shears' and day=d and label=bucket;
      passed := public.hq_scrubs_event(p_key,ch,k,p_event->>'page',coalesce((p_event->>'gap')::int,0));
      passed := passed and exists (select 1 from hq.reach_events where site='scrubs-and-shears'
          and day=d and kind=k and channel=ch and hits=original+1)
        and exists (select 1 from hq.reach_reports where source='Audience · scrubs-and-shears'
          and day=d and label=bucket and value=original_report+1);
    else
      select coalesce(sum(case k when 'view' then views else clicks end),0)
        into original from hq.affiliate_placements where day=b and tag=t and asin=a and placement=pos;
      passed := public.hq_record_affiliate_placement(p_key,t,a,k,pos);
      passed := passed and exists (select 1 from hq.affiliate_placements where day=b and tag=t and asin=a
          and placement=pos and (case k when 'view' then views else clicks end)=original+1);
    end if;
    raise exception using errcode='P8101',message='Roll back the check';
  exception when sqlstate 'P8101' then
    null;
  end;
  return coalesce(passed,false);
end;
$$;
revoke all on function public.hq_scrubs_probe(text,jsonb) from public,anon,authenticated;
grant execute on function public.hq_scrubs_probe(text,jsonb) to anon,service_role;
