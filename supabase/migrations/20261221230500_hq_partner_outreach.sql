begin;

-- Owner-only outbound history, independent of public submissions.
create table hq.partner_outreach (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  payload jsonb not null check (jsonb_typeof(payload)='object' and payload->>'id'=id
    and jsonb_typeof(payload->'events')='array' and jsonb_array_length(payload->'events') between 1 and 200),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
create unique index partner_outreach_company on hq.partner_outreach (lower(btrim(payload->>'company')));
create unique index partner_outreach_email on hq.partner_outreach (lower(payload->>'email'))
  where coalesce(payload->>'email','') <> '';
alter table hq.partner_outreach enable row level security;
revoke all on hq.partner_outreach from public, anon, authenticated, service_role;

create function public.hq_outreach_list(p_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform hq.assert_key(p_key);
  return coalesce((select jsonb_agg(payload || jsonb_build_object('revision',revision)
    order by payload->>'due' nulls last, payload->>'company')
    from hq.partner_outreach), '[]'::jsonb);
end $$;

create function public.hq_outreach_write(p_key text, p_rows jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
  r jsonb;
  n integer := 0;
  rev integer;
begin
  perform hq.assert_key(p_key);
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 50
    then raise exception 'Invalid batch'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    rev := (r->>'revision')::integer;
    if rev = 0 then
      insert into hq.partner_outreach (id, payload)
      values (r->>'id',r-'revision') on conflict do nothing;
    elsif rev > 0 and jsonb_array_length(p_rows) = 1 then
      -- One writer can reserve a due record. Never remove history or reopen an opt-out.
      update hq.partner_outreach set payload=r-'revision', revision=revision+1, updated_at=clock_timestamp()
      where id=r->>'id' and revision=rev
        and (r->'events') @> (payload->'events')
        and (payload->>'stage'<>'opted_out' or r->>'stage'='opted_out');
    else raise exception 'Invalid revision';
    end if;
    if found then n := n+1; end if;
  end loop;
  return n;
end $$;

revoke all on function public.hq_outreach_list(text), public.hq_outreach_write(text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.hq_outreach_list(text), public.hq_outreach_write(text,jsonb) to anon;

commit;
