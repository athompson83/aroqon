-- Independent counters keep the landing attribution and Stripe reconciliation intact.
create table hq.nremt_free_daily(
 day date not null, stage text not null check(stage in ('workspace','finished','compare','review','checkout','monthly','pass')),
 entry text not null check(entry in ('workspace','home','study','session','exam','cody','ecg','anatomy','access')),
 hits integer not null check(hits between 1 and 1000000), primary key(day,stage,entry)
);
create table hq.nremt_free_links(
 receipt text primary key check(receipt ~ '^[a-f0-9]{64}$'),
 entry text not null, expires date not null, converted boolean not null default false
);
alter table hq.nremt_free_daily enable row level security;
alter table hq.nremt_free_links enable row level security;
revoke all on hq.nremt_free_daily,hq.nremt_free_links from public,anon,authenticated;

create function public.hq_nremt_free(p_key text,p_stage text,p_entry text,p_link text)
returns boolean language plpgsql security definer set search_path='' as $$
declare d date := (now() at time zone 'America/New_York')::date;
 origin text := p_entry;
begin
 perform hq.assert_key(p_key);
 if p_stage in ('monthly','pass') then
   if p_entry is not null or p_link is null or p_link !~ '^[a-f0-9]{64}$' then return false; end if;
   update hq.nremt_free_links set converted=true where receipt=p_link and expires>=d and not converted returning entry into origin;
   if not found then return true; end if;
 elsif p_stage in ('workspace','finished') then
   if p_entry is distinct from 'workspace' or p_link is not null then return false; end if;
 elsif p_stage in ('compare','review','checkout') then
   if p_entry is null or p_entry not in ('home','study','session','exam','cody','ecg','anatomy','access') then return false; end if;
   if p_stage='checkout' then
     if p_link is null or p_link !~ '^[a-f0-9]{64}$' then return false; end if;
     delete from hq.nremt_free_links where expires<d;
     insert into hq.nremt_free_links(receipt,entry,expires) values(p_link,p_entry,d+9) on conflict do nothing;
     if not found then return true; end if;
   elsif p_link is not null then return false; end if;
 else return false; end if;
 insert into hq.nremt_free_daily as t values(d,p_stage,origin,1)
 on conflict(day,stage,entry) do update set hits=t.hits+1 where t.hits<1000000;
 return found;
end; $$;

create function public.hq_nremt_free_report(p_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'America/New_York')::date;
begin
 perform hq.assert_key(p_key);
 return coalesce((select jsonb_agg(t order by day,stage,entry) from hq.nremt_free_daily t where day between d-90 and d),'[]'::jsonb);
end; $$;
revoke all on function public.hq_nremt_free(text,text,text,text),public.hq_nremt_free_report(text) from public,anon,authenticated;
grant execute on function public.hq_nremt_free(text,text,text,text),public.hq_nremt_free_report(text) to anon,authenticated;
