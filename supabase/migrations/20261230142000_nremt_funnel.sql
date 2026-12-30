-- Anonymous daily counts. Server receipts are single-purpose replay guards.
create table hq.nremt_daily(
  day date not null, stage text not null check(stage in
    ('landing','started','completed','signup','pricing','requested','account','checkout','monthly','pass','stripe_monthly','stripe_pass','stripe_checkout')),
  path text not null check(path in ('direct','sample','other','all')),
  hits int not null check(hits between 0 and 1000000), primary key(day,stage,path)
);
create table hq.nremt_receipts(
  receipt text primary key check(receipt ~ '^[a-f0-9]{64}$'),
  expires date not null
);
alter table hq.nremt_daily enable row level security;
alter table hq.nremt_receipts enable row level security;
revoke all on hq.nremt_daily,hq.nremt_receipts from public,anon,authenticated;
create function public.hq_nremt_stage(p_key text,p_stage text,p_path text,p_receipt text)
returns boolean language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'America/New_York')::date;
begin
 perform hq.assert_key(p_key);
 if p_path is null or p_stage is null or p_path not in ('direct','sample','other') then return false; end if;
 if p_stage in ('requested','account','checkout','monthly','pass') then
   if p_receipt is null or p_receipt !~ '^[a-f0-9]{64}$' then return false; end if;
   delete from hq.nremt_receipts where expires < d;
   insert into hq.nremt_receipts values(p_receipt,d+9) on conflict do nothing;
   if not found then return true; end if;
 elsif p_stage not in ('landing','started','completed','signup','pricing') or p_receipt is not null
    or p_path='other' or (p_stage in ('landing','started','completed') and p_path<>'direct') then return false;
 end if;
 insert into hq.nremt_daily as t values(d,p_stage,p_path,1)
 on conflict(day,stage,path) do update set hits=t.hits+1 where t.hits<1000000;
 return found;
end; $$;
create function public.hq_nremt_report(p_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'America/New_York')::date;
begin
 perform hq.assert_key(p_key);
 return coalesce((select jsonb_agg(t order by day,stage,path) from hq.nremt_daily t
  where day between d-90 and d or day between date '2026-12-23' and date '2027-01-06'),'[]'::jsonb);
end; $$;
revoke all on function public.hq_nremt_stage(text,text,text,text),public.hq_nremt_report(text) from public,anon,authenticated;
grant execute on function public.hq_nremt_stage(text,text,text,text),public.hq_nremt_report(text) to anon,authenticated;
