-- Fix ON CONFLICT column resolution while keeping the RPC parameter names stable.
-- Function arguments are referenced as $1/$2; unqualified conflict targets are columns.
create or replace function public.admin_record_member_registry_import_exceptions(source_file text, exception_rows jsonb)
returns integer language plpgsql security definer set search_path=public as $$
#variable_conflict use_column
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

