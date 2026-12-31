create table hq.book_routes(tag text, placement text, site text not null, label text not null, skus text[] not null, primary key(tag,placement));
create unique index book_single_slot on hq.book_routes(tag) where tag like 'arq%';
create table hq.book_orders(day date, tag text, asin text, ordered integer check(ordered between 0 and 1000000), shipped integer check(shipped between 0 and 1000000), returned integer check(returned between 0 and 1000000), cents integer check(abs(cents)<=100000000), updated_at timestamptz default now(), primary key(day,tag,asin), check(ordered is not null or shipped is not null or returned is not null or cents is not null));
alter table hq.book_routes enable row level security;
alter table hq.book_orders enable row level security;
revoke all on hq.book_routes,hq.book_orders from public,anon,authenticated;
insert into hq.book_routes values
('arqnrshelf-20','nr-shelf','masterthenremt.com','Exam bookshelf',array['1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ']),
('arqnrpreview-20','nr-preview','masterthenremt.com','Exam book preview',array['1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ']),
('arqnrpractice-20','nr-practice','masterthenremt.com','Practice results',array['B0HT8GPPJC','B0HT2XMPRW']),
('arqnremtresult-20','emt-results','masterthenremt.com','EMT results guide',array['B0HT8GPPJC']),
('arqnrmedcase-20','medic-cases','masterthenremt.com','Paramedic cases',array['B0HT2XMPRW']),
('arqnrvidexam-20','video-exam','masterthenremt.com','Exam video library',array['1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ']),
('arqnrvidecg-20','video-ecg','masterthenremt.com','ECG video library',array['B0HRSC53RD','B0HRVG3B2H','B0HRSBPYJ6','B0HRVM4BJP','LULYV64Y86','B0HW4T68GM','B0HTQ29X51']),
('arqecghome-20','ecg-home','masteringcardiology.com','Cardiology home',array['B0HRSC53RD','B0HRVG3B2H','B0HRSBPYJ6','B0HRVM4BJP','LULYV64Y86','B0HW4T68GM','B0HTQ29X51']),
('arqecgshelf-20','ecg-shelf','masteringcardiology.com','ECG bookshelf',array['B0HRSC53RD','B0HRVG3B2H','B0HRSBPYJ6','B0HRVM4BJP','LULYV64Y86','B0HW4T68GM','B0HTQ29X51']),
('arqecglab-20','ecg-lab','masteringcardiology.com','ECG Lab',array['B0HRSBPYJ6']),
('arqecglesson-20','ecg-learn','masteringcardiology.com','ECG lessons',array['B0HRSC53RD']),
('arqecgpreview-20','ecg-preview','masteringcardiology.com','ECG preview',array['B0HRSC53RD','B0HRVG3B2H','B0HRSBPYJ6','B0HRVM4BJP','LULYV64Y86','B0HW4T68GM','B0HTQ29X51']),
('arqtrhome-20','tr-home','theresuscitationist.com','Resuscitationist home',array['1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ']),
('arqtrshelf-20','tr-shelf','theresuscitationist.com','Clinical bookshelf',array['1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ']),
('arqtrpreview-20','tr-preview','theresuscitationist.com','Clinical preview',array['1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ']),
('direct-family','family-bible','authorhub-amber.vercel.app','Bible coloring sample',array['B0HX67KLY7']),
('direct-scrubs','rn-rhythm','scrubsandshears.com','Nursing rhythm guide',array['B0HRSBPYJ6']),
('direct-certivo','nr-shelf','certivoems.com','Exam bookshelf',array['1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ']),
('direct-certivo','nr-preview','certivoems.com','Exam book preview',array['1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ']),
('direct-certivo','nr-practice','certivoems.com','Practice results',array['B0HT8GPPJC','B0HT2XMPRW']),
('direct-certivo','emt-results','certivoems.com','EMT results guide',array['B0HT8GPPJC']),
('direct-certivo','medic-cases','certivoems.com','Paramedic cases',array['B0HT2XMPRW']),
('direct-certivo','video-exam','certivoems.com','Exam video library',array['1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ']),
('direct-certivo','video-ecg','certivoems.com','ECG video library',array['B0HRSC53RD','B0HRVG3B2H','B0HRSBPYJ6','B0HRVM4BJP','LULYV64Y86','B0HW4T68GM','B0HTQ29X51']);
CREATE OR REPLACE FUNCTION public.hq_record_affiliate_placement(p_key text, p_tag text, p_asin text, p_kind text, p_placement text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform hq.assert_key(p_key);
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
$function$
;
CREATE OR REPLACE FUNCTION public.hq_affiliate_activity(p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform hq.assert_key(p_key);
  return (with monthly as (
    select tag,asin,to_char(day,'YYYY-MM') as month,sum(views) as views,sum(clicks) as clicks
    from hq.affiliate_events group by 1,2,3
  ), detail as (
    select tag,asin,to_char(day,'YYYY-MM') as month,
      jsonb_agg(jsonb_build_object('day',day,'placement',placement,'views',views,'clicks',clicks) order by day desc,placement) as detail
    from hq.affiliate_placements where day >= date '2026-12-30' group by 1,2,3
  )
  select coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('detail',coalesce(d.detail,'[]'::jsonb))),'[]'::jsonb)
  from monthly m left join detail d using (tag,asin,month));
end
$function$
;
CREATE OR REPLACE FUNCTION public.hq_campaign_window(p_key text, p_end date, p_days integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    where day between greatest(start_day,date '2026-12-30') and p_end group by 1) t),
  'signups',(select coalesce(jsonb_agg(t),'[]') from (
    select label as name,sum(value) as hits from hq.reach_reports
    where source='Newsletter campaigns' and day between start_day and p_end group by 1) t)
  );
end $function$
;
create or replace function public.hq_book_sales(p_key text,p_rows jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform hq.assert_key(p_key);
 if p_rows is not null then
   if jsonb_array_length(p_rows) not between 1 and 1000 or exists (
    select 1 from jsonb_to_recordset(p_rows) x(day date,tag text,asin text)
    where day < date '2026-12-31' or day > (now() at time zone 'America/Los_Angeles')::date
    or not exists(select from hq.book_routes r where r.tag=x.tag and r.tag like 'arq%' and x.asin=any(r.skus) and x.asin not like 'LUL%')
   ) then raise exception 'Invalid tag, date or item'; end if;
   insert into hq.book_orders as b(day,tag,asin,ordered,shipped,returned,cents)
   select * from jsonb_to_recordset(p_rows) as x(day date,tag text,asin text,ordered int,shipped int,returned int,cents int)
   on conflict(day,tag,asin) do update set ordered=coalesce(excluded.ordered,b.ordered), shipped=coalesce(excluded.shipped,b.shipped), returned=coalesce(excluded.returned,b.returned), cents=coalesce(excluded.cents,b.cents),updated_at=now();
 end if;
 return (with placed as (
  select day,tag,asin,placement,views,clicks from hq.affiliate_placements where day>=date '2026-12-25'
 ), remainder as (
  select e.day,e.tag,e.asin,'unassigned' as placement,e.views-coalesce(p.v,0) as views,e.clicks-coalesce(p.c,0) as clicks
  from hq.affiliate_events e left join (select day,tag,asin,sum(views) v,sum(clicks) c from placed group by 1,2,3) p using(day,tag,asin)
  where e.day>=date '2026-12-25' and e.asin in ('1735825212','B0HTDCRG5L','B0HVCK75SB','B0HRSC53RD','B0HRSBPYJ6','B0HRVG3B2H','B0HRVM4BJP','B0HW4T68GM','B0HT8GPPJC','B0HVW86VBG','B0HT2XMPRW','B0HVW7MHQ7','B0C2DPTSPH','B0HTQ29X51','B0HX67KLY7','LULW46D5NW','LULJE74KVM','LULYV64Y86','LULGJK6KQ4','LULZMJ6JYY','LULM2R7RZZ','LUL45G7GYW','LUL7KNRNVJ') and e.tag in ('arqnremtbooks-20','arqecgbooks-20','arqresusbooks-20','arqresusgear-20','nremtbooks-20','ecglabbooks-20','resusbooks-20','resushome-20')
 ), traffic as (
  select * from placed union all select * from remainder where views>0 or clicks>0
 ), sales as (
  select o.*,r.placement from hq.book_orders o join hq.book_routes r using(tag)
 ), totals as (
  select day,tag,asin,placement,coalesce(views,0) as views,coalesce(clicks,0) as clicks,ordered,shipped,returned,cents,updated_at from traffic full join sales using(day,tag,asin,placement)
 ) select coalesce(jsonb_agg(t order by day desc,tag,asin),'[]'::jsonb) from totals t);
end
$$;
revoke all on function public.hq_book_sales(text,jsonb) from public;
grant execute on function public.hq_book_sales(text,jsonb) to anon,authenticated,service_role;
notify pgrst,'reload schema';