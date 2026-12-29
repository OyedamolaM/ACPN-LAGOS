-- Read imported premises directly; a roster entry does not assert ownership,
-- approved premises status, GPS coordinates or membership approval.
create or replace function public.admin_imported_pharmacies(
  zone_filter text default '', search_text text default '', page_size integer default 100, page_offset integer default 0
) returns table(registry_key text,member_name text,premise_name text,zone text,email text,phone text,total_count bigint)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  return query
    with premises as (
      select r.pcn_number,r.full_name,trim(p.name) name,r.zone,r.email,r.phone
      from member_registry_2026 r cross join lateral regexp_split_to_table(r.premise_name,';[[:space:]]*') p(name)
      where trim(p.name)<>''
      union
      select r.pcn_number,r.full_name,trim(l.premise_name),r.zone,r.email,r.phone
      from member_roster_levies l join member_registry_2026 r on r.pcn_number=l.pcn_number
      where trim(l.premise_name)<>''
    ), unique_premises as (
      select distinct on (p.pcn_number,lower(trim(p.name))) p.*
      from premises p order by p.pcn_number,lower(trim(p.name)),p.name
    )
    select p.pcn_number,p.full_name,p.name,p.zone,p.email,p.phone,count(*) over()
    from unique_premises p
    where (trim(zone_filter)='' or lower(trim(p.zone))=lower(trim(zone_filter)))
      and (trim(search_text)='' or position(lower(trim(search_text)) in lower(concat_ws(' ',p.full_name,p.pcn_number,p.name,p.zone)))>0)
    order by lower(p.name),p.pcn_number
    limit greatest(1,least(coalesce(page_size,100),500)) offset greatest(0,coalesce(page_offset,0));
end $$;
revoke all on function public.admin_imported_pharmacies(text,text,integer,integer) from public,anon;
grant execute on function public.admin_imported_pharmacies(text,text,integer,integer) to authenticated;

create or replace function public.admin_roster_zone_statistics()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  with members as (
    select r.pcn_number,coalesce(nullif(trim(p.zone),''),nullif(trim(r.zone),''),'Not set') zone
    from member_registry_2026 r
    left join lateral (
      select p.zone from member_profiles p
      where p.user_id=r.claimed_user_id or upper(p.pcn_number)=upper(r.pcn_number)
      order by (p.user_id=r.claimed_user_id) desc nulls last,p.user_id limit 1
    ) p on true
    union all
    select p.user_id::text,coalesce(nullif(trim(p.zone),''),'Not set')
    from member_profiles p where not exists (
      select 1 from member_registry_2026 r where r.claimed_user_id=p.user_id or upper(r.pcn_number)=upper(p.pcn_number)
      or exists(select 1 from auth.users u where u.id=p.user_id and u.raw_app_meta_data->>'imported_roster_pcn'=r.pcn_number)
    )
  ), zones as (
    select min(zone) zone,count(*) total from members group by lower(zone)
  )
  select jsonb_build_object('imported_members',(select count(*) from member_registry_2026),
    'imported_with_zone',(select count(*) from member_registry_2026 where trim(zone)<>''),
    'total_members',(select count(*) from members),
    'by_zone',coalesce((select jsonb_agg(to_jsonb(z) order by z.total desc,z.zone) from zones z),'[]'::jsonb)) into result;
  return result;
end $$;
revoke all on function public.admin_roster_zone_statistics() from public,anon;
grant execute on function public.admin_roster_zone_statistics() to authenticated;
