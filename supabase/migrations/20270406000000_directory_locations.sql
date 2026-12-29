-- All active members can use the directory, with addresses from approved pharmacy records.
drop function public.member_directory(text,int);
CREATE OR REPLACE FUNCTION public.member_directory(term text default '', page_offset int default 0)
returns table(full_name text, zone text, premise_name text, address text, pcn text, phone text, email text)
language plpgsql stable security definer set search_path=public as $$
declare admin boolean := coalesce(is_admin(), false);
begin
  if not admin and not exists(select 1 from member_profiles m where m.user_id=auth.uid() and m.profile_status='active')
    then raise exception 'The directory is for active members'; end if;
  return query
    select r.full_name::text, r.zone::text, x.name, coalesce(a.address,''),
      case when admin and r.pcn_number not like 'NOPCN-%' then split_part(r.pcn_number,'#',1) else '' end,
      case when admin then r.phone::text else '' end,
      case when admin then r.email::text else '' end
    from member_registry_2026 r
    cross join lateral (select trim(part) as name from unnest(string_to_array(coalesce(nullif(r.premise_name,''),' '),';')) part) x
    left join lateral (
      select string_agg(distinct p.premise_address::text, ' | ') as address from member_pharmacies p
      where p.status='approved' and x.name<>''
        and lower(regexp_replace(p.premise_name,'[^a-zA-Z0-9]','','g'))=lower(regexp_replace(x.name,'[^a-zA-Z0-9]','','g'))
        and (r.zone='' or lower(trim(p.zone))=lower(trim(r.zone)))
    ) a on true
    where strpos(lower(concat_ws(' ',r.full_name,r.zone,x.name,a.address)), lower(trim(term))) > 0
    order by x.name, r.full_name, r.pcn_number
    limit 50 offset greatest(page_offset,0);
end; $$;
revoke all on function public.member_directory(text,int) from public, anon;
grant execute on function public.member_directory(text,int) to authenticated;
