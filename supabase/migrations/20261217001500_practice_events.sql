begin;
create table hq.practice_events(
 day date not null,
 source text not null check(source in ('ecg_paper','ecg_measure','ecg_waves','community','lms','worksheet','instructor','newsletter','organic','ketorolac','hydromorphone','medication','quiz')),
 kind text not null check(kind in ('arrival','answer','lab','download')),
 hits int not null default 0,
 primary key(day,source,kind)
);
alter table hq.practice_events enable row level security;
revoke all on hq.practice_events from public,anon,authenticated;
create function public.hq_practice_count(p_key text,p_source text,p_kind text) returns boolean language plpgsql security definer set search_path='' as $fn$
begin
 perform hq.assert_key(p_key);
 insert into hq.practice_events as p(day,source,kind,hits)
 values((now() at time zone 'America/New_York')::date,p_source,p_kind,1)
 on conflict (day,source,kind) do update set hits=p.hits+1 where p.hits<100000;
 return found;
end
$fn$;
create function public.hq_practice_report(p_key text) returns jsonb language plpgsql security definer set search_path='' as $fn$
begin
 perform hq.assert_key(p_key);
 return (select coalesce(jsonb_agg(t),'[]'::jsonb) from (
  select source,kind,sum(hits) filter(where age_days < 28) as recent,sum(hits) filter(where age_days >=28) as previous
  from (select source,kind,hits,(now() at time zone 'America/New_York')::date-day as age_days from hq.practice_events) a
  where age_days between 0 and 55 group by source,kind
 ) t);
end
$fn$;
revoke all on function public.hq_practice_count(text,text,text),public.hq_practice_report(text) from public,anon,authenticated;
grant execute on function public.hq_practice_count(text,text,text),public.hq_practice_report(text) to anon;
commit;
select relrowsecurity,has_table_privilege('anon','hq.practice_events','select') as direct_read from pg_class where oid='hq.practice_events'::regclass;
