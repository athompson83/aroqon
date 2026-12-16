begin;
create table hq.affiliate_events (
 day date not null,
 tag text not null,
 asin text not null,
 views integer not null default 0,
 clicks integer not null default 0,
 primary key(day,tag,asin)
);
alter table hq.affiliate_events enable row level security;
revoke all on hq.affiliate_events from public,anon,authenticated;

create function public.hq_record_affiliate(p_key text,p_tag text,p_asin text,p_kind text)
returns boolean language plpgsql security definer set search_path='' as $fn$
begin
 perform hq.assert_key(p_key);
 if p_kind is null or p_kind not in ('view','click') or not exists (
  select from hq.affiliate_workspace w, jsonb_array_elements(w.payload->'products') as p
  where w.id and p->>'asin'=p_asin and p->>'retired'='false' and (p->'tags') ? p_tag
 ) then return false; end if;
 insert into hq.affiliate_events as e(day,tag,asin,views,clicks)
 values((now() at time zone 'America/Los_Angeles')::date,p_tag,p_asin,(p_kind='view')::int,(p_kind='click')::int)
 on conflict(day,tag,asin) do update
 set views=e.views+excluded.views, clicks=e.clicks+excluded.clicks
 where (excluded.views=1 and e.views<100000) or (excluded.clicks=1 and e.clicks<100000);
 return found;
end
$fn$;
create function public.hq_affiliate_activity(p_key text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
begin
 perform hq.assert_key(p_key);
 return (select coalesce(jsonb_agg(t),'[]'::jsonb) from (
   select tag,asin,to_char(day,'YYYY-MM') as month,sum(views) as views,sum(clicks) as clicks
   from hq.affiliate_events group by 1,2,3
 ) t);
end
$fn$;
revoke all on function public.hq_record_affiliate(text,text,text,text),public.hq_affiliate_activity(text) from public,anon,authenticated;
grant execute on function public.hq_record_affiliate(text,text,text,text),public.hq_affiliate_activity(text) to anon;

update hq.affiliate_workspace w
set payload=jsonb_set(payload,'{products}', (payload->'products') || coalesce((
 select jsonb_agg(item) from jsonb_array_elements($products$[{"asin":"B011NT5HIQ","title":"EMI ECG calipers","topic":"Interval practice","tags":["ecgtools-20","resusgear-20","resusstudyyt-20"],"retired":false},{"asin":"1423251490","title":"QuickStudy ECG guide","topic":"Rhythm reference","tags":["ecgtools-20","resusgear-20","resusstudyyt-20"],"retired":false},{"asin":"1423251385","title":"QuickStudy anatomy flash cards","topic":"Anatomy review","tags":["nremtkit-20","resusgear-20","resusstudyyt-20"],"retired":false},{"asin":"B0CW36HY19","title":"Stethoscope name tag","topic":"Assessment lab","tags":["nremtkit-20","resusgear-20","resusstudyyt-20"],"retired":false},{"asin":"B0CWSB1N8F","title":"Rite in the Rain pocket notebooks · 3 pack","topic":"Study notes","tags":["nremtkit-20","resusgear-20","resusstudyyt-20"],"retired":false},{"asin":"B07N1G7179","title":"LED penlights · 2 pack","topic":"Skills lab","tags":["nremtkit-20","resusgear-20","resusstudyyt-20"],"retired":false}]$products$::jsonb) item
 where not exists (select from jsonb_array_elements(w.payload->'products') old_item where old_item->>'asin'=item->>'asin')
),'[]'::jsonb)),revision=revision+1,saved_at=now() where id and payload is not null;
commit;
select revision,jsonb_array_length(payload->'products') as products,jsonb_array_length(payload->'reports') as reports,relrowsecurity,has_table_privilege('anon','hq.affiliate_events','select') as direct_read from hq.affiliate_workspace,pg_class where oid='hq.affiliate_events'::regclass;
