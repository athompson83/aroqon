-- Fixed, per-day counters. No visitor, URL, query string or source text is stored.
-- Preserve the original hq_reach_event contract for all other audience events.
create function public.hq_study_event(p_key text,p_site text,p_channel text,p_kind text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform hq.assert_key(p_key);
  if (p_site = 'masteringcardiology' and (
        (p_kind in ('home_view','quiz_start','nremt_sample') and p_channel in ('direct','owned','other'))
        or (p_kind = 'quiz_arrival' and p_channel in ('masterthenremt','theresuscitationist'))))
     or (p_site = 'master-the-nremt' and (
        (p_kind = 'sample_arrival' and p_channel = 'masteringcardiology')
        or (p_kind = 'quiz_link' and p_channel = 'masterthenremt'))) then
    insert into hq.reach_events as t(day,site,channel,kind)
    values ((now() at time zone 'America/New_York')::date,p_site,p_channel,'study.' || p_kind)
    on conflict(day,site,channel,kind) do update set hits=t.hits+1 where t.hits<100000;
    return found;
  end if;
  return false;
end;
$$;
revoke all on function public.hq_study_event(text,text,text,text) from public,anon,authenticated;
grant execute on function public.hq_study_event(text,text,text,text) to anon;
