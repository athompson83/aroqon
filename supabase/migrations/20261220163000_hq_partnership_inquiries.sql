begin;

create table hq.partnership_inquiries (
  id uuid primary key default gen_random_uuid(),
  source text not null check (length(source) between 1 and 70 and source ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  submission_id uuid not null,
  name text not null check (length(name) between 1 and 120),
  company text not null check (length(company) between 1 and 160),
  email text not null check (length(email) between 3 and 254),
  message text not null check (length(message) between 1 and 4000),
  received_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new','contacted','proposal','booked','declined')),
  notes text not null default '' check (length(notes) <= 4000),
  unique (source, submission_id)
);

create index partnership_inquiries_recent
  on hq.partnership_inquiries (received_at desc, id desc);

alter table hq.partnership_inquiries enable row level security;
revoke all on hq.partnership_inquiries from public, anon, authenticated, service_role;

create function public.hq_partnership_accept(p_key text, p_input jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare
  v_source text;
  v_submission uuid;
  v_existing hq.partnership_inquiries%rowtype;
begin
  perform hq.assert_key(p_key);
  v_source := p_input->>'source';
  v_submission := (p_input->>'submissionId')::uuid;
  insert into hq.partnership_inquiries (source, submission_id, name, company, email, message)
  values (v_source, v_submission, p_input->>'name', p_input->>'company', p_input->>'email', p_input->>'message')
  on conflict (source,submission_id) do nothing;
  if found then return 'created'; end if;

  select * into strict v_existing from hq.partnership_inquiries
  where source=v_source and submission_id=v_submission;
  if row(v_existing.name,v_existing.company,v_existing.email,v_existing.message)
    is not distinct from row(p_input->>'name',p_input->>'company',p_input->>'email',p_input->>'message')
  then return 'duplicate'; end if;
  return 'conflict';
end $$;

create function public.hq_partnership_list(p_key text, p_offset integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform hq.assert_key(p_key);
  if p_offset is null or p_offset < 0 or p_offset > 100000 then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',id,'source',source,'submissionId',submission_id,'name',name,
      'company',company,'email',email,'message',message,'status',status,'notes',notes,
      'receivedAt',received_at,'updatedAt',updated_at
    ) order by received_at desc,id desc)
    from (select * from hq.partnership_inquiries
      order by received_at desc,id desc limit 26 offset p_offset) as inquiries
  ),'[]'::jsonb);
end $$;

create function public.hq_partnership_save(p_key text, p_input jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform hq.assert_key(p_key);
  update hq.partnership_inquiries
    set status=p_input->>'status', notes=p_input->>'notes', updated_at=clock_timestamp()
    where id=(p_input->>'id')::uuid and updated_at=(p_input->>'updatedAt')::timestamptz;
  return found;
end $$;

revoke all on function public.hq_partnership_accept(text,jsonb),
  public.hq_partnership_list(text,integer),public.hq_partnership_save(text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.hq_partnership_accept(text,jsonb),
  public.hq_partnership_list(text,integer),public.hq_partnership_save(text,jsonb) to anon;

commit;
