-- Keep invalid or duplicate master-roster rows visible for administrator
-- follow-up instead of discarding the upload preview after import.
CREATE TABLE IF NOT EXISTS public.member_registry_import_exceptions (
  id uuid primary key default gen_random_uuid(),
  source_file text not null check (char_length(source_file) between 1 and 200),
  row_number integer not null check (row_number > 0),
  reason text not null check (char_length(reason) between 1 and 500),
  raw_record jsonb not null default '{}'::jsonb,
  uploaded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open','resolved')),
  resolution_note text not null default '' check (char_length(resolution_note) <= 1000),
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz,
  unique(source_file,row_number,uploaded_by)
);
alter table public.member_registry_import_exceptions enable row level security;
revoke all on public.member_registry_import_exceptions from public,anon,authenticated;
grant select on public.member_registry_import_exceptions to authenticated;
DROP POLICY IF EXISTS "Admins view roster import exceptions" ON public.member_registry_import_exceptions;
create policy "Admins view roster import exceptions" on public.member_registry_import_exceptions
  for select to authenticated using (public.is_admin());

create or replace function public.admin_record_member_registry_import_exceptions(source_file text, exception_rows jsonb)
returns integer language plpgsql security definer set search_path=public as $$
declare saved integer;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if char_length(trim(coalesce($1,''))) not between 1 and 200 then raise exception 'Invalid source file name'; end if;
  if jsonb_typeof($2) is distinct from 'array' then raise exception 'Invalid roster exception batch'; end if;
  if jsonb_array_length($2)>500 then raise exception 'Invalid roster exception batch'; end if;
  insert into public.member_registry_import_exceptions(source_file,row_number,reason,raw_record,uploaded_by)
  select trim($1),x.row_number,left(trim(x.reason),500),coalesce(x.raw_record,'{}'::jsonb),auth.uid()
  from jsonb_to_recordset($2) as x(row_number integer,reason text,raw_record jsonb)
  where x.row_number>0 and char_length(trim(coalesce(x.reason,''))) between 1 and 500
    and jsonb_typeof(coalesce(x.raw_record,'{}'::jsonb))='object'
  on conflict(source_file,row_number,uploaded_by) do update set reason=excluded.reason,raw_record=excluded.raw_record,
    created_at=now(),status='open',resolution_note='',resolved_by=null,resolved_at=null;
  get diagnostics saved=row_count;
  return saved;
end $$;
revoke all on function public.admin_record_member_registry_import_exceptions(text,jsonb) from public,anon;
grant execute on function public.admin_record_member_registry_import_exceptions(text,jsonb) to authenticated;

create or replace function public.admin_member_registry_import_exception_queue(page_size integer default 100,page_offset integer default 0)
returns table(id uuid,source_file text,row_number integer,reason text,raw_record jsonb,created_at timestamptz,status text,resolution_note text)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  return query select e.id,e.source_file,e.row_number,e.reason,e.raw_record,e.created_at,e.status,e.resolution_note
    from public.member_registry_import_exceptions e where e.status='open'
    order by e.created_at desc,e.source_file,e.row_number
    limit greatest(1,least(coalesce(page_size,100),200)) offset greatest(coalesce(page_offset,0),0);
end $$;
revoke all on function public.admin_member_registry_import_exception_queue(integer,integer) from public,anon;
grant execute on function public.admin_member_registry_import_exception_queue(integer,integer) to authenticated;

create or replace function public.admin_resolve_member_registry_import_exception(target_id uuid,note text default '')
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if char_length(trim(coalesce(note,'')))>1000 then raise exception 'Resolution note is too long'; end if;
  update public.member_registry_import_exceptions set status='resolved',resolution_note=trim(coalesce(note,'')),
    resolved_by=auth.uid(),resolved_at=now() where id=target_id and status='open';
  if not found then raise exception 'Open import exception not found'; end if;
end $$;
revoke all on function public.admin_resolve_member_registry_import_exception(uuid,text) from public,anon;
grant execute on function public.admin_resolve_member_registry_import_exception(uuid,text) to authenticated;
