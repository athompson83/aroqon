begin;
create table hq.affiliate_workspace (
  id boolean primary key default true check (id),
  revision integer not null default 0,
  payload jsonb,
  saved_at timestamptz default now()
);
alter table hq.affiliate_workspace enable row level security;
revoke all on hq.affiliate_workspace from public, anon, authenticated;
insert into hq.affiliate_workspace (id) values (true);
create function public.hq_affiliates(p_key text, p_revision integer default null, p_payload jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  perform hq.assert_key(p_key);
  if p_payload is not null then
    if jsonb_typeof(p_payload) <> 'object' or jsonb_typeof(p_payload->'products') is distinct from 'array'
       or jsonb_typeof(p_payload->'reports') is distinct from 'array' or octet_length(p_payload::text)>900000 then
       raise exception 'Invalid affiliate data';
    end if;
    update hq.affiliate_workspace set payload=p_payload, revision=revision+1, saved_at=now() where id and revision=p_revision;
    if not found then raise exception 'Stale revision'; end if;
  end if;
  return (select jsonb_build_object('revision',revision,'payload',payload) from hq.affiliate_workspace where id);
end
$fn$;
revoke all on function public.hq_affiliates(text, integer, jsonb) from public,anon,authenticated;
grant execute on function public.hq_affiliates(text, integer, jsonb) to anon;
commit;
select revision, relrowsecurity, has_table_privilege('anon','hq.affiliate_workspace','select') as direct_read from hq.affiliate_workspace, pg_class where oid='hq.affiliate_workspace'::regclass;
