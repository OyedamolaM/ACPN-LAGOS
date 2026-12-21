-- The directory exposes only opted-in, active professional details.
-- Search is performed in PostgreSQL so callers cannot select private profile columns.
create or replace function public.member_directory_filters()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if auth.uid() is null or (not public.is_admin() and not exists(
    select 1 from public.member_profiles where user_id=auth.uid() and profile_status='active'
  )) then raise exception 'Active member or administrator required' using errcode='42501'; end if;
  select jsonb_build_object(
    'zones',coalesce((select jsonb_agg(zone order by zone) from (select distinct zone from public.member_profiles where profile_status='active' and directory_visible and zone<>'') z),'[]'::jsonb),
    'lgas',coalesce((select jsonb_agg(lga order by lga) from (select distinct lga from public.member_profiles where profile_status='active' and directory_visible and lga<>'') l),'[]'::jsonb),
    'practice_types',coalesce((select jsonb_agg(practice_type order by practice_type) from (select distinct practice_type from public.member_profiles where profile_status='active' and directory_visible and practice_type<>'') t),'[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function public.member_directory_filters() from public,anon;
grant execute on function public.member_directory_filters() to authenticated;

create or replace function public.search_member_directory(
  search_text text default '', zone_filter text default '', lga_filter text default '',
  practice_filter text default '', page_size integer default 25, page_offset integer default 0
)
returns table(
  user_id uuid, full_name text, pcn_number text, premise_name text, premise_address text,
  zone text, lga text, lcda text, practice_type text, practice_role text, has_emblem boolean
) language plpgsql stable security definer set search_path=public as $$
declare term text:=lower(trim(coalesce(search_text,'')));
begin
  if auth.uid() is null or (not public.is_admin() and not exists(
    select 1 from public.member_profiles where user_id=auth.uid() and profile_status='active'
  )) then raise exception 'Active member or administrator required' using errcode='42501'; end if;
  return query
  select p.user_id,trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,''))),
    p.pcn_number,p.premise_name,p.premise_address,p.zone,p.lga,p.lcda,p.practice_type,p.practice_role,p.has_emblem
  from public.member_profiles p
  where p.profile_status='active' and p.directory_visible
    and (coalesce(zone_filter,'')='' or lower(p.zone)=lower(trim(zone_filter)))
    and (coalesce(lga_filter,'')='' or lower(p.lga)=lower(trim(lga_filter)))
    and (coalesce(practice_filter,'')='' or p.practice_type=practice_filter)
    and (term='' or strpos(lower(concat_ws(' ',p.first_name,p.middle_names,p.surname,p.pcn_number,p.premise_name,p.premise_address,p.zone,p.lga,p.lcda)),term)>0)
  order by p.surname,p.first_name,p.user_id
  limit greatest(1,least(coalesce(page_size,25),100)) offset greatest(coalesce(page_offset,0),0);
end $$;
revoke all on function public.search_member_directory(text,text,text,text,integer,integer) from public,anon;
grant execute on function public.search_member_directory(text,text,text,text,integer,integer) to authenticated;
