-- Daily placement detail uses the same Pacific dates as the existing book rollup.
alter table hq.affiliate_placements
 add column if not exists previews integer not null default 0 check(previews >= 0),
 add column if not exists card_clicks integer not null default 0 check(card_clicks >= 0),
 add column if not exists reader_clicks integer not null default 0 check(reader_clicks >= 0);

-- Sales-only IDs are deliberately absent from the public event allowlist.
insert into hq.book_routes(site,tag,placement,label,skus)
select x.site,x.id,x.id,x.label,r.skus from hq.book_routes r cross join (values
 ('masterthenremt.com','ap-nr-card-paid','EMS · Catalog checkout'),
 ('masterthenremt.com','ap-nr-reader-paid','EMS · Preview checkout'),
 ('scrubsandshears.com','ap-rn-card-paid','Nursing · Catalog checkout'),
 ('scrubsandshears.com','ap-rn-reader-paid','Nursing · Preview checkout')
) x(site,id,label)
where r.tag='ap-lulu-sales' on conflict(tag,placement) do nothing;


CREATE OR REPLACE FUNCTION public.hq_record_affiliate_placement(p_key text, p_tag text, p_asin text, p_kind text, p_placement text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform hq.assert_key(p_key);
  if p_tag like 'ap-%' then
    if p_kind is null or p_kind not in ('view','click','preview','card_click','reader_click')
       or p_tag like '%-paid' or p_tag='ap-lulu-sales'
       or not exists(select from hq.book_routes where tag=p_tag and placement=p_placement and p_asin=any(skus))
       then return false; end if;
    insert into hq.affiliate_placements as a(day,tag,asin,placement,views,clicks,previews,card_clicks,reader_clicks)
    values ((now() at time zone 'America/Los_Angeles')::date,p_tag,p_asin,p_placement,
      (p_kind='view')::int,(p_kind in ('click','card_click','reader_click'))::int,
      (p_kind='preview')::int,(p_kind='card_click')::int,(p_kind='reader_click')::int)
    on conflict(day,tag,asin,placement) do update set
      views=a.views+excluded.views, clicks=a.clicks+excluded.clicks, previews=a.previews+excluded.previews,
      card_clicks=a.card_clicks+excluded.card_clicks, reader_clicks=a.reader_clicks+excluded.reader_clicks
    where a.views+excluded.views<=100000 and a.clicks+excluded.clicks<=100000 and a.previews+excluded.previews<=100000;
    return found;
  elsif p_kind in ('preview','card_click','reader_click') then return false; end if;
  if p_kind in ('view','click') and exists(select 1 from hq.book_routes where tag=p_tag and placement=p_placement and p_asin=any(skus)) then
    insert into hq.affiliate_placements as e(day,tag,asin,placement,views,clicks)
    values((now() at time zone 'America/Los_Angeles')::date,p_tag,p_asin,p_placement,(p_kind='view')::int,(p_kind='click')::int)
    on conflict(day,tag,asin,placement) do update set views=e.views+excluded.views,clicks=e.clicks+excluded.clicks
    where (excluded.views=1 and e.views<100000) or (excluded.clicks=1 and e.clicks<100000);
    if not found then return false; end if;
    if p_tag like 'arq%' and p_asin not like 'LUL%' then
      insert into hq.affiliate_events as e(day,tag,asin,views,clicks)
      values((now() at time zone 'America/Los_Angeles')::date,p_tag,p_asin,(p_kind='view')::int,(p_kind='click')::int)
      on conflict(day,tag,asin) do update set views=e.views+excluded.views,clicks=e.clicks+excluded.clicks;
    end if;
    return true;
  end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.hq_book_sales(p_key text, p_rows jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform hq.assert_key(p_key);
 if p_rows is not null then
   if exists (select from jsonb_to_recordset(p_rows) x(tag text,ordered int,shipped int,returned int,cents int,day date) where tag in ('ap-lulu-sales','ap-nr-card-paid','ap-nr-reader-paid','ap-rn-card-paid','ap-rn-reader-paid') and (ordered is null or shipped is not null or returned is not null or cents is not null or day < date '2027-01-01' or day is null)) then raise exception 'Lulu requires verified daily units only'; end if;
   if jsonb_array_length(p_rows) not between 1 and 1000 or exists (
    select 1 from jsonb_to_recordset(p_rows) x(day date,tag text,asin text)
    where day < date '2026-12-31' or day > (now() at time zone 'America/Los_Angeles')::date
    or not exists(select from hq.book_routes r where r.tag=x.tag and x.asin=any(r.skus) and ((r.tag like 'arq%' and x.asin not like 'LUL%') or (r.tag in ('ap-lulu-sales','ap-nr-card-paid','ap-nr-reader-paid','ap-rn-card-paid','ap-rn-reader-paid') and x.asin like 'LUL%')))
   ) then raise exception 'Invalid tag, date or item'; end if;
   insert into hq.book_orders as b(day,tag,asin,ordered,shipped,returned,cents)
   select * from jsonb_to_recordset(p_rows) as x(day date,tag text,asin text,ordered int,shipped int,returned int,cents int)
   on conflict(day,tag,asin) do update set ordered=coalesce(excluded.ordered,b.ordered), shipped=coalesce(excluded.shipped,b.shipped), returned=coalesce(excluded.returned,b.returned), cents=coalesce(excluded.cents,b.cents),updated_at=now();
 end if;
 return (with placed as (
  select day,tag,asin,placement,views,clicks,previews,card_clicks,reader_clicks from hq.affiliate_placements where day>=date '2026-12-25'
 ), remainder as (
  select e.day,e.tag,e.asin,'unassigned' as placement,e.views-coalesce(p.v,0) as views,e.clicks-coalesce(p.c,0) as clicks,0 as previews,0 as card_clicks,0 as reader_clicks
  from hq.affiliate_events e left join (select day,tag,asin,sum(views) v,sum(clicks) c from placed group by 1,2,3) p using(day,tag,asin)
  where e.day>=date '2026-12-25' and e.asin in ('1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','B0HX67KLY7','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ') and e.tag in ('arqnremtbooks-20','arqecgbooks-20','arqresusbooks-20','arqresusgear-20','nremtbooks-20','ecglabbooks-20','resusbooks-20','resushome-20')
 ), traffic as (
  select * from placed union all select * from remainder where views>0 or clicks>0
 ), sales as (
  select o.*,r.placement from hq.book_orders o join hq.book_routes r using(tag)
 ), totals as (
  select day,tag,asin,placement,coalesce(views,0) as views,coalesce(clicks,0) as clicks,coalesce(previews,0) previews,coalesce(card_clicks,0) card_clicks,coalesce(reader_clicks,0) reader_clicks,ordered,shipped,returned,cents,updated_at from traffic full join sales using(day,tag,asin,placement)
 ) select coalesce(jsonb_agg(t order by day desc,tag,asin),'[]'::jsonb) from totals t);
end
$function$;

-- Test the write path and the dashboard read path in a rolled-back subtransaction.
create or replace function public.hq_atlas_probe(p_key text,p_event jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  t text:=p_event->>'tag'; a text:=p_event->>'asin'; k text:=p_event->>'kind';
  d date:=(now() at time zone 'America/Los_Angeles')::date;
  oldrow hq.affiliate_placements%rowtype;
  passed boolean:=false;
begin
  perform hq.assert_key(p_key);
  if t !~ '^ap-(nr|rn)-' or t is distinct from p_event->>'placement' then return false; end if;
  select * into oldrow from hq.affiliate_placements where day=d and asin=a and tag=t and placement=t;
  begin
    if not public.hq_record_affiliate_placement(p_key,t,a,k,t) then return false; end if;
    select exists(select from jsonb_to_recordset(public.hq_book_sales(p_key,null))
      x(day date,tag text,asin text,placement text,views int,clicks int,previews int,card_clicks int,reader_clicks int)
      where x.day=d and x.tag=t and x.placement=t and x.asin=a
      and x.views=coalesce(oldrow.views,0)+(k='view')::int
      and x.previews=coalesce(oldrow.previews,0)+(k='preview')::int
      and x.card_clicks=coalesce(oldrow.card_clicks,0)+(k='card_click')::int
      and x.reader_clicks=coalesce(oldrow.reader_clicks,0)+(k='reader_click')::int
      and x.clicks=coalesce(oldrow.clicks,0)+(k in ('click','card_click','reader_click'))::int) into passed;
    raise exception using errcode='P8101',message='Rollback atlas check';
  exception when sqlstate 'P8101' then null;
  end;
  return coalesce(passed,false);
end;
$$;
revoke all on function public.hq_atlas_probe(text,jsonb) from public,anon,authenticated;
grant execute on function public.hq_atlas_probe(text,jsonb) to anon,service_role;

