begin;
create table hq.reach_daily (
 day date not null, site text not null check(site ~ '^[a-z0-9-]{1,70}$'),
 requests bigint not null, home bigint not null, google bigint not null,
 openai bigint not null, bing bigint not null, perplexity bigint not null,
 primary key(day,site), check(least(requests,home,google,openai,bing,perplexity)>=0),
 check(requests>=home+google+openai+bing+perplexity)
);
create table hq.reach_events (
 day date not null, site text not null, channel text not null, kind text not null,
 hits integer not null default 1, primary key(day,site,channel,kind)
);
create table hq.reach_reports (
 day date not null, source text not null, label text not null, value numeric not null,
 updated timestamptz not null default now(), primary key(day,source,label)
);
alter table hq.reach_daily enable row level security;
alter table hq.reach_events enable row level security;
alter table hq.reach_reports enable row level security;
revoke all on hq.reach_daily,hq.reach_events,hq.reach_reports from public,anon,authenticated;

create function public.hq_reach_event(p_key text,p_site text,p_channel text,p_kind text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform hq.assert_key(p_key);
 if p_site not in ('masteringcardiology','master-the-nremt','the-resuscitationist','captivate','rise','certivo','proficiencyai','the-ai-signal','the-239')
 or p_channel not in ('google','bing','chatgpt','perplexity','claude','gemini','social','youtube','owned','direct','referral','chatgpt_paid')
 or p_kind not in ('view','engaged','amazon','lulu','play','listen60','signup','download','pricing','study') then return false; end if;
 insert into hq.reach_events as t(day,site,channel,kind) values((now() at time zone 'America/New_York')::date,p_site,p_channel,p_kind)
 on conflict(day,site,channel,kind) do update set hits=t.hits+1 where t.hits<100000;
 return found;
end $$;

create function public.hq_reach_import(p_key text,p_web jsonb,p_reports jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform hq.assert_key(p_key);
 if jsonb_array_length(p_web)>1500 or jsonb_array_length(p_reports)>500 then return false; end if;
 insert into hq.reach_daily
 select (r->>0)::date,r->>1,(r->>2)::bigint,(r->>3)::bigint,(r->>4)::bigint,(r->>5)::bigint,(r->>6)::bigint,(r->>7)::bigint from jsonb_array_elements(p_web) r
 on conflict(day,site) do update set requests=excluded.requests,home=excluded.home,google=excluded.google,openai=excluded.openai,bing=excluded.bing,perplexity=excluded.perplexity;
 insert into hq.reach_reports(day,source,label,value)
 select (r->>0)::date,r->>1,r->>2,(r->>3)::numeric from jsonb_array_elements(p_reports) r
 on conflict(day,source,label) do update set value=excluded.value,updated=now();
 return true;
end $$;

create function public.hq_reach(p_key text,p_days integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare today date := (now() at time zone 'America/New_York')::date;
begin
 perform hq.assert_key(p_key);
 if p_days not in (1,7,28) then return null; end if;
 return jsonb_build_object('today',today,
 'web',coalesce((select jsonb_agg(t order by requests desc) from (
 select site,sum(requests) requests,sum(home) home,sum(google) google,sum(openai) openai,sum(bing) bing,sum(perplexity) perplexity,count(*) days,max(day) latest
 from hq.reach_daily where day>=today-p_days and day<today group by site)t),'[]'::jsonb),
 'trend',coalesce((select jsonb_agg(t order by day) from (
 select day,sum(requests) requests,sum(home) home from hq.reach_daily where day>=today-p_days and day<today group by day)t),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(t) from (
 select site,channel,kind,sum(hits) hits from hq.reach_events where day>today-p_days group by site,channel,kind)t),'[]'::jsonb),
 'reports',coalesce((select jsonb_agg(t) from (
 select distinct on(source,label) day,source,label,value from hq.reach_reports order by source,label,day desc)t),'[]'::jsonb));
end $$;

revoke all on function public.hq_reach_event(text,text,text,text),public.hq_reach_import(text,jsonb,jsonb),public.hq_reach(text,integer) from public,anon,authenticated;
grant execute on function public.hq_reach_event(text,text,text,text),public.hq_reach_import(text,jsonb,jsonb),public.hq_reach(text,integer) to anon;
commit;
select relrowsecurity,has_table_privilege('anon',oid,'select') as direct_read from pg_class where oid='hq.reach_daily'::regclass;
