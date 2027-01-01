-- Update the live event and the matching Eastern-day report in one transaction.
create or replace function public.hq_scrubs_event(p_key text, p_channel text, p_kind text, p_page text, p_gap integer)
returns boolean language plpgsql security definer set search_path = '' as $$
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
    (p_page is null or length(p_page)>100 or p_page !~ '^(other|/|/(guide-[a-z-]+|drug-[a-z-]+|notebook|study-guides|progress|pharmacology|nclex-practice)[.]html)$')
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
$$;
revoke all on function public.hq_scrubs_event(text,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.hq_scrubs_event(text,text,text,text,integer) to anon, service_role;
