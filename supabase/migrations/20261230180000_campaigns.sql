create table hq.campaign_events (
  day date not null, site text not null, campaign text not null, via text not null,
  kind text not null, hits int not null check (hits between 1 and 1000000),
  primary key (day,site,campaign,via,kind)
);
alter table hq.campaign_events enable row level security;
revoke all on hq.campaign_events from public,anon,authenticated;
create function public.hq_campaign_hit(p_key text,p_site text,p_campaign text,p_via text,p_kind text)
returns boolean language plpgsql security definer set search_path='' as $$
declare d date := (now() at time zone 'America/New_York')::date;
begin
  perform hq.assert_key(p_key);
  if (p_site in ('masteringcardiology','master-the-nremt','the-resuscitationist')
    and p_via in ('youtube','instagram','facebook','tiktok','x','linkedin','beehiiv','newsletter','reader','scrubsandshears','masteringcardiology','masterthenremt','theresuscitationist','other')
    and p_kind in ('view','engaged','study','pricing','signup','newsletter','amazon','lulu','download','play','listen60')
    and (p_campaign in ('profile','nremt50','study_bridge','pharmacology','clinical_brief','nursing_hub','handoff_s1e1','ecg_paper','ecg_measure','ecg_waves','ecg','ecg_reel','masteringcardiology','ecg_dm','emt50','paramedic50','nclex50','hotwash','instagram_referral','youtube_video')
      or p_campaign ~ '^hotwash_s[1-9][0-9]?e[1-9][0-9]?$'
      or (p_campaign ~ '^weekly_[0-9]{8}$' and substring(p_campaign from 8) between to_char(d-366,'YYYYMMDD') and to_char(d+1,'YYYYMMDD'))
      or (length(p_campaign)<=100 and exists(select 1 from hq.newsletter_promotions where campaign=p_campaign)))) is not true
    then return false; end if;
  insert into hq.campaign_events as c values(d,p_site,p_campaign,p_via,p_kind,1)
    on conflict(day,site,campaign,via,kind) do update set hits=c.hits+1 where c.hits<1000000;
  return found;
end $$;
create function public.hq_campaign_window(p_key text,p_end date,p_days int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare start_day date := p_end-p_days+1;
begin
  perform hq.assert_key(p_key);
  if p_end is null or p_days is null or p_days not in (1,7,28) then return null; end if;
  return jsonb_build_object(
  'traffic', (select coalesce(jsonb_agg(t),'[]') from (
    select site,campaign,via,kind,day>=start_day as current_period,sum(hits) as hits
      from hq.campaign_events where day between start_day-p_days and p_end group by 1,2,3,4,5
    ) t),
  'promotions', (select coalesce(jsonb_agg(t),'[]') from (
    select (published_at at time zone 'America/New_York')::date as issue, campaign,channel,state,variant,
           (updated_at at time zone 'America/New_York')::date as updated
    from hq.newsletter_promotions where published_at>=now()-interval '35 days'
    order by published_at desc,channel limit 160) t),
  'practice', (select coalesce(jsonb_agg(t),'[]') from (
    select source as name,kind,sum(hits) as hits from hq.practice_events
    where day between start_day and p_end and source<>'organic' group by 1,2) t),
  'placements',(select coalesce(jsonb_agg(t),'[]') from (
    select placement as name,sum(views) as views,sum(clicks) as clicks from hq.affiliate_placements
    where day between greatest(start_day,date '2026-12-31') and p_end group by 1) t),
  'signups',(select coalesce(jsonb_agg(t),'[]') from (
    select label as name,sum(value) as hits from hq.reach_reports
    where source='Newsletter campaigns' and day between start_day and p_end group by 1) t)
  );
end $$;
revoke all on function public.hq_campaign_hit(text,text,text,text,text),public.hq_campaign_window(text,date,int) from public,anon,authenticated;
grant execute on function public.hq_campaign_hit(text,text,text,text,text),public.hq_campaign_window(text,date,int) to anon,service_role;
notify pgrst, 'reload schema';
