begin;
-- One increment per accepted outbound click. Match prefix() in src/lib/human.ts.
create function public.hq_show_click(p_key text, p_show text, p_platform text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  d date := (statement_timestamp() at time zone 'America/New_York')::date;
  bucket text;
begin
  perform hq.assert_key(p_key);
  if p_show is null or p_show not in ('hotwash','handoff')
    or p_platform is null or p_platform not in (
      'spotify','youtube','pocket-casts','amazon-music','tunein','apple-podcasts',
      'audible','iheartradio','overcast','castro','rss'
    ) then return false;
  end if;
  bucket := ((d - date '1970-01-01') % 32)::text || '|podcast ' || p_show || ' ' || p_platform;
  insert into hq.reach_reports as r(day,source,label,value)
  values (d,'Audience · the-resuscitationist',bucket,1)
  on conflict(day,source,label) do update
     set value = r.value + 1, updated = now();
  return found;
end $$;
revoke all on function public.hq_show_click(text,text,text) from public, anon, authenticated;
grant execute on function public.hq_show_click(text,text,text) to anon;
commit;
