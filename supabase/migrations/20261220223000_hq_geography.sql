begin;
create table hq.geography_week (
  site text not null check (site in ('the-resuscitationist','masteringcardiology','master-the-nremt')),
  slot smallint not null check (slot between 0 and 7),
  week_start date not null,
  country text not null check (country ~ '^[A-Z]{2}$'),
  -- Empty region denotes the country-level bucket.
  region text not null check (region = '' or region ~ '^[A-Z0-9]{1,3}$'),
  hits bigint not null check (hits > 0),
  primary key (site, slot, country, region)
);
alter table hq.geography_week enable row level security;
revoke all on hq.geography_week from public, anon, authenticated, service_role;

create function public.hq_geography_increment(p_key text, p_site text, p_country text, p_region text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  w date := date_trunc('week', statement_timestamp() at time zone 'America/New_York')::date;
  s smallint := (((w - date '2020-01-06') / 7) % 8)::smallint;
begin
  perform hq.assert_key(p_key);
  if p_site is null or p_site not in ('the-resuscitationist','masteringcardiology','master-the-nremt')
    or p_country is null or p_country !~ '^[A-Z]{2}$'
    or p_country in ('XX','ZZ','EU','UN','QO')
    or (p_region is not null and p_region !~ '^[A-Z0-9]{1,3}$') then
    return false;
  end if;
  insert into hq.geography_week as current_bucket (site, slot, week_start, country, region, hits)
    select p_site, s, w, p_country, bucket, 1
    from unnest(array[''::text, p_region]) as region_bucket(bucket)
    where bucket is not null
    order by bucket
  on conflict (site, slot, country, region) do update
    set week_start = excluded.week_start,
        hits = case when current_bucket.week_start = excluded.week_start then current_bucket.hits + 1 else 1 end
    where current_bucket.week_start <= excluded.week_start;
  return true;
end $$;

create function public.hq_geography_previous_week(p_key text, p_site text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  w date := date_trunc('week', statement_timestamp() at time zone 'America/New_York')::date - 7;
  s smallint := (((w - date '2020-01-06') / 7) % 8)::smallint;
begin
  perform hq.assert_key(p_key);
  if p_site is null or p_site not in ('the-resuscitationist','masteringcardiology','master-the-nremt') then
    raise exception 'Invalid property' using errcode = '22023';
  end if;
  return jsonb_build_object('weekStart', w, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object('country', country, 'region', nullif(region,''), 'band', band)
      order by band desc, country, region)
    from (
      select country, region, hits / 20 * 20 as band
      from hq.geography_week
      where site = p_site and slot = s and week_start = w and hits >= 20
      order by hits / 20 desc, country, region
      limit 32
    ) as buckets
  ), '[]'::jsonb));
end $$;

revoke all on function public.hq_geography_increment(text,text,text,text),
  public.hq_geography_previous_week(text,text) from public, anon, authenticated, service_role;
-- Follow existing private HQ RPC pattern: the anonymous gateway role must
-- present the backend-only HQ key, and never receives direct table grants.
grant execute on function public.hq_geography_increment(text,text,text,text),
  public.hq_geography_previous_week(text,text) to anon;
commit;
