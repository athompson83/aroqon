begin;
create or replace function public.hq_reach_event(p_key text,p_site text,p_channel text,p_kind text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform hq.assert_key(p_key);
 if p_site not in ('masteringcardiology','master-the-nremt','the-resuscitationist','captivate','rise','certivo','proficiencyai','the-ai-signal','the-239','scrubs-and-shears')
 or p_channel not in ('google','bing','chatgpt','perplexity','claude','gemini','social','youtube','owned','direct','referral','chatgpt_paid')
 or p_kind not in ('view','engaged','amazon','lulu','play','listen60','signup','download','pricing','study','quiz_start','quiz_complete','referral_click') then return false; end if;
 if p_kind in ('quiz_start','quiz_complete','referral_click') and p_site <> 'scrubs-and-shears' then return false; end if;
 insert into hq.reach_events as t(day,site,channel,kind) values((now() at time zone 'America/New_York')::date,p_site,p_channel,p_kind)
 on conflict(day,site,channel,kind) do update set hits=t.hits+1 where t.hits<100000;
 return found;
end $$;

commit;
