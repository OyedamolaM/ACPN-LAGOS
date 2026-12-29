-- Define the accepted zone and state executive titles in the member profile.
alter table public.member_profiles
  add column if not exists zone_position_other text not null default '';

alter table public.member_profiles
  drop constraint if exists member_profiles_zone_position_allowed;

update public.member_profiles
set zone_position = case zone_position
  when 'past_zc' then 'past_zonal_coordinator'
  when 'current_zc' then 'zonal_coordinator'
  when 'past_zs' then 'past_zonal_secretary'
  when 'current_zs' then 'zonal_secretary'
  when 'zonal_coordinator' then 'zonal_coordinator'
  when 'past_zonal_coordinator' then 'past_zonal_coordinator'
  when 'zonal_secretary' then 'zonal_secretary'
  when 'past_zonal_secretary' then 'past_zonal_secretary'
  when 'assistant_zonal_secretary' then 'assistant_zonal_secretary'
  when 'vice_zonal_secretary' then 'vice_zonal_secretary'
  when 'immediate_past_zonal_secretary' then 'immediate_past_zonal_secretary'
  when 'ipc_internal_auditor' then 'ipc_internal_auditor'
  when 'publicity_secretary' then 'publicity_secretary'
  when 'financial_secretary' then 'financial_secretary'
  when 'treasurer' then 'treasurer'
  when 'state_chairman' then 'state_chairman'
  when 'state_vice_chairman' then 'state_vice_chairman'
  when 'immediate_past_state_chairman' then 'immediate_past_state_chairman'
  when 'other' then 'other'
  else zone_position
end;

ALTER TABLE public.member_profiles DROP CONSTRAINT IF EXISTS member_profiles_zone_position_allowed;
ALTER TABLE public.member_profiles DROP CONSTRAINT IF EXISTS member_profiles_zone_position_allowed;
alter table public.member_profiles
  add constraint member_profiles_zone_position_allowed check (zone_position in (
    '', 'zonal_coordinator', 'past_zonal_coordinator', 'zonal_secretary',
    'past_zonal_secretary', 'assistant_zonal_secretary', 'vice_zonal_secretary',
    'immediate_past_zonal_secretary', 'ipc_internal_auditor', 'publicity_secretary',
    'financial_secretary', 'treasurer', 'state_chairman', 'state_vice_chairman',
    'immediate_past_state_chairman', 'other'
  ));

grant update (zone_position_other) on public.member_profiles to authenticated;

-- Return the optional write-in text alongside each member's selected title.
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
