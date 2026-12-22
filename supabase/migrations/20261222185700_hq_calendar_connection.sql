begin;

-- Single-owner connection metadata only. No keys, Google tokens or raw events.
create table hq.calendar_connection (
  singleton boolean primary key default true check (singleton),
  pairing uuid not null default gen_random_uuid(),
  deployment text check (deployment ~ '^[a-zA-Z0-9_-]{25,180}$'),
  checked_at timestamptz,
  wake uuid,
  held jsonb not null default '[]' check (jsonb_typeof(held) = 'array')
);
alter table hq.calendar_connection enable row level security;
revoke all on hq.calendar_connection from public, anon, authenticated, service_role;

create function public.hq_calendar_connection(p_key text, p_mode text, p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform hq.assert_key(p_key);
  if p_mode = 'pair' then
    insert into hq.calendar_connection (singleton) values (true) on conflict do nothing;
  elsif p_mode = 'disconnect' then
    delete from hq.calendar_connection where pairing = (p_data->>'pairing')::uuid;
  elsif p_mode = 'endpoint' then
    update hq.calendar_connection set deployment = p_data->>'deployment'
      where pairing = (p_data->>'pairing')::uuid;
  elsif p_mode = 'complete' then
    update hq.calendar_connection set checked_at = clock_timestamp(),
      wake = coalesce((p_data->>'wake')::uuid,wake), held = p_data->'held'
      where pairing = (p_data->>'pairing')::uuid;
  elsif p_mode is distinct from 'read' then
    raise exception 'Invalid mode';
  end if;
  return (select to_jsonb(c)-'singleton' from hq.calendar_connection c);
end $$;
revoke all on function public.hq_calendar_connection(text,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.hq_calendar_connection(text,text,jsonb) to anon;
commit;
