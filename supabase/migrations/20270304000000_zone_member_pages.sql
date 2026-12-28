-- Show all member-supplied profile details to authenticated members with access
-- to the zone, together with current zonal leaders. There is no directory opt-in.
create or replace function public.member_accessible_zones()
returns text[] language plpgsql stable security definer set search_path=public as $$
declare result text[];
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if public.has_state_dues_access() then
    select coalesce(array_agg(z.zone order by z.zone),'{}'::text[]) into result
      from (select distinct trim(zone) zone from public.member_profiles where profile_status='active' and trim(zone)<>'') z;
  else
    select coalesce(array_agg(z.zone order by z.zone),'{}'::text[]) into result from (
      select distinct trim(p.zone) zone from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active' and trim(p.zone)<>''
      union
      select distinct trim(l.zone) zone from public.member_zone_leaders l where l.user_id=auth.uid() and l.active and trim(l.zone)<>''
    ) z;
  end if;
  return result;
end $$;
revoke all on function public.member_accessible_zones() from public,anon;
grant execute on function public.member_accessible_zones() to authenticated;

create or replace function public.member_zone_page(target_zone text,page_size integer default 30,page_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb; normalized_zone text:=lower(trim(coalesce(target_zone,''))); take_count integer:=greatest(1,least(coalesce(page_size,30),50)); skip_count integer:=greatest(coalesce(page_offset,0),0); member_count integer;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if normalized_zone='' then raise exception 'Choose a zone'; end if;
  if not public.has_state_dues_access()
    and not exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active' and lower(trim(p.zone))=normalized_zone)
    and not exists(select 1 from public.member_zone_leaders l where l.user_id=auth.uid() and l.active and lower(trim(l.zone))=normalized_zone)
  then raise exception 'This zone page is not available to your account' using errcode='42501'; end if;

  select count(*)::integer into member_count from public.member_profiles p
    where p.profile_status='active' and lower(trim(p.zone))=normalized_zone;
  select jsonb_build_object(
    'zone',max(trim(p.zone)),
    'active_member_count',(select count(*) from public.member_profiles m where m.profile_status='active' and lower(trim(m.zone))=normalized_zone),
    'member_count',member_count,
    'leaders',coalesce((select jsonb_agg(jsonb_build_object('user_id',l.user_id,'full_name',trim(concat_ws(' ',nullif(m.first_name,''),nullif(m.middle_names,''),nullif(m.surname,'')))) order by m.surname,m.first_name)
      from public.member_zone_leaders l join public.member_profiles m on m.user_id=l.user_id
      where l.active and lower(trim(l.zone))=normalized_zone and m.profile_status='active'),'[]'::jsonb),
    'members',coalesce((select jsonb_agg(to_jsonb(rows) order by rows.surname,rows.first_name) from (
      select p2.user_id,p2.first_name,p2.surname,trim(concat_ws(' ',nullif(p2.first_name,''),nullif(p2.middle_names,''),nullif(p2.surname,''))) full_name,
        p2.account_email,p2.member_class,p2.gender,p2.date_of_birth,p2.graduation_year,p2.graduation_school,p2.pcn_number,p2.whatsapp_phone,
        p2.premise_name,p2.premise_address,p2.office_phone,p2.company_email,p2.zone,p2.lga,p2.lcda,p2.practice_type,p2.zone_position,p2.zone_position_other,p2.practice_role,p2.has_emblem
      from public.member_profiles p2 where p2.profile_status='active' and lower(trim(p2.zone))=normalized_zone
      order by p2.surname,p2.first_name,p2.user_id limit take_count offset skip_count
    ) rows),'[]'::jsonb),
    'has_more',member_count>skip_count+take_count
  ) into result
  from public.member_profiles p where p.profile_status='active' and lower(trim(p.zone))=normalized_zone;
  if result is null then raise exception 'No active members are assigned to this zone'; end if;
  return result;
end $$;
revoke all on function public.member_zone_page(text,integer,integer) from public,anon;
grant execute on function public.member_zone_page(text,integer,integer) to authenticated;
