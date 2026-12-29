-- Directory read straight from the imported roster, so each re-import updates it.
-- Contacts and PCN are returned to administrators only.
CREATE OR REPLACE FUNCTION public.member_directory(term text default '', page_offset int default 0)
returns table(full_name text, zone text, premise_name text, pcn text, phone text, email text)
language plpgsql stable security definer set search_path=public as $$
declare admin boolean := coalesce(is_admin(), false);
begin
  if not admin and not (
    exists(select 1 from member_profiles m where m.user_id=auth.uid() and m.profile_status='active')
    and coalesce(member_has_current_dues_access(), false)
  ) then raise exception 'The directory is for active members with current dues'; end if;
  return query
    select r.full_name::text, r.zone::text, r.premise_name::text,
      case when admin and r.pcn_number not like 'NOPCN-%' then split_part(r.pcn_number,'#',1) else '' end,
      case when admin then r.phone::text else '' end,
      case when admin then r.email::text else '' end
    from member_registry_2026 r
    where strpos(lower(concat_ws(' ',r.full_name,r.zone,r.premise_name)), lower(trim(term))) > 0
    order by r.full_name, r.pcn_number
    limit 50 offset greatest(page_offset,0);
end; $$;
revoke all on function public.member_directory(text,int) from public, anon;
grant execute on function public.member_directory(text,int) to authenticated;
