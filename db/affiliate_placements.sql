create table hq.affiliate_placements (
  day date not null,
  tag text not null,
  asin text not null,
  placement text not null,
  views integer not null default 0,
  clicks integer not null default 0,
  primary key(day,tag,asin,placement)
);
alter table hq.affiliate_placements enable row level security;
revoke all on hq.affiliate_placements from public,anon,authenticated;

create function public.hq_record_affiliate_placement(p_key text,p_tag text,p_asin text,p_kind text,p_placement text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform hq.assert_key(p_key);
  if (case p_tag
    when 'arqecgbooks-20' then (p_placement,p_asin) in (('ecg-lab','B0HRSBPYJ6'),('ecg-learn','B0HRSC53RD'))
    when 'arqnremtbooks-20' then
      (p_placement,p_asin) in (('emt-results','B0HT8GPPJC'),('medic-cases','B0HT2XMPRW'))
      or (p_placement in ('video-ecg','video-exam') and p_asin in ('B0HT8GPPJC','B0HT2XMPRW','B0HRSBPYJ6','B0HW4T68GM','B0HVCK75SB','B0HTDCRG5L'))
    else false end) is not true then return false; end if;
  if not public.hq_record_affiliate(p_key,p_tag,p_asin,p_kind) then return false; end if;
  insert into hq.affiliate_placements as e (day,tag,asin,placement,views,clicks)
  values ((now() at time zone 'America/Los_Angeles')::date,p_tag,p_asin,p_placement,(p_kind='view')::int,(p_kind='click')::int)
  on conflict(day,tag,asin,placement) do update set views=e.views+excluded.views,clicks=e.clicks+excluded.clicks;
  return true;
end
$$;
revoke all on function public.hq_record_affiliate_placement(text,text,text,text,text) from public, authenticated,anon;
grant execute on function public.hq_record_affiliate_placement(text,text,text,text,text) to anon,service_role;

create or replace function public.hq_affiliate_activity(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform hq.assert_key(p_key);
  return (with monthly as (
    select tag,asin,to_char(day,'YYYY-MM') as month,sum(views) as views,sum(clicks) as clicks
    from hq.affiliate_events group by 1,2,3
  ), detail as (
    select tag,asin,to_char(day,'YYYY-MM') as month,
      jsonb_agg(jsonb_build_object('day',day,'placement',placement,'views',views,'clicks',clicks) order by day desc,placement) as detail
    from hq.affiliate_placements where day >= date '2026-12-31' group by 1,2,3
  )
  select coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('detail',coalesce(d.detail,'[]'::jsonb))),'[]'::jsonb)
  from monthly m left join detail d using (tag,asin,month));
end
$$;
notify pgrst, 'reload schema';
