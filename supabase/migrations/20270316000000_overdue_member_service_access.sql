-- Dues access is a service-access gate, not an automated suspension.
-- Members keep sign-in, dues, receipts, support and pharmacy management.
create or replace function public.member_has_current_dues_access()
returns boolean language plpgsql stable security definer set search_path=public as $$
declare local_today date; local_year integer;
begin
  if auth.uid() is null then return false; end if;
  if public.is_admin() or public.is_super_admin() then return true; end if;
  if exists(select 1 from public.member_official_roles r where r.user_id=auth.uid() and r.active and r.role='executive')
    or exists(select 1 from public.member_zone_leaders z where z.user_id=auth.uid() and z.active) then return true; end if;
  if not exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active') then return false; end if;
  local_today:=(now() at time zone 'Africa/Lagos')::date;
  local_year:=extract(year from local_today)::integer;
  return not exists(
    select 1 from public.member_pharmacies b
    join public.member_dues_rate_cards r on r.membership_year=local_year and r.active and r.zonal_configured and lower(r.zone)=lower(trim(b.zone))
    where b.owner_user_id=auth.uid() and b.status in ('active','pending_review') and local_today>r.due_date
      and not exists(select 1 from public.member_dues_payments d where d.pharmacy_id=b.id and d.membership_year=local_year and d.status='paid')
      and not exists(select 1 from public.member_dues_payments d where d.user_id=auth.uid() and d.pharmacy_id is null and d.membership_year=local_year and d.status='paid')
  );
end $$;
revoke all on function public.member_has_current_dues_access() from public,anon;
grant execute on function public.member_has_current_dues_access() to authenticated;

create or replace function public.can_access_member_event(target_event uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select (public.member_has_current_dues_access() and exists(
    select 1 from public.member_events e join public.member_profiles p on p.user_id=auth.uid()
    where e.id=target_event and e.status in ('published','completed') and p.profile_status='active'
      and case e.access_scope
        when 'all_members' then true
        when 'zone' then lower(p.zone)=lower(e.access_value)
        when 'member_class' then p.member_class=e.access_value
        when 'practice_role' then p.practice_role=e.access_value
        when 'official_role' then case e.access_value
          when 'executive' then exists(select 1 from public.member_official_roles r where r.user_id=p.user_id and r.role='executive' and r.active)
          when 'zonal_leader' then exists(select 1 from public.member_zone_leaders z where z.user_id=p.user_id and z.active)
          when 'admin' then public.is_admin()
          when 'super_admin' then public.is_super_admin()
          else false end
        else false end
  )) or (public.is_admin() and exists(select 1 from public.member_events where id=target_event));
$$;
revoke all on function public.can_access_member_event(uuid) from public,anon;
grant execute on function public.can_access_member_event(uuid) to authenticated;

create or replace function public.member_directory_filters()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if auth.uid() is null or (not public.is_admin() and (not public.member_has_current_dues_access() or not exists(select 1 from public.member_profiles where user_id=auth.uid() and profile_status='active'))) then
    raise exception 'Current dues access and active membership required' using errcode='42501';
  end if;
  select jsonb_build_object(
    'zones',coalesce((select jsonb_agg(zone order by zone) from (select distinct zone from public.member_profiles where profile_status='active' and zone<>'') z),'[]'::jsonb),
    'lgas',coalesce((select jsonb_agg(lga order by lga) from (select distinct lga from public.member_profiles where profile_status='active' and lga<>'') l),'[]'::jsonb),
    'lcdas',coalesce((select jsonb_agg(lcda order by lcda) from (select distinct lcda from public.member_profiles where profile_status='active' and lcda<>'') c),'[]'::jsonb),
    'practice_types',coalesce((select jsonb_agg(practice_type order by practice_type) from (select distinct practice_type from public.member_profiles where profile_status='active' and practice_type<>'') t),'[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function public.member_directory_filters() from public,anon;
grant execute on function public.member_directory_filters() to authenticated;

create or replace function public.search_member_directory(
  search_text text default '', zone_filter text default '', lga_filter text default '',
  practice_filter text default '', page_size integer default 25, page_offset integer default 0,
  lcda_filter text default ''
)
returns table(user_id uuid,full_name text,pcn_number text,premise_name text,premise_address text,
  zone text,lga text,lcda text,practice_type text,practice_role text,has_emblem boolean)
language plpgsql stable security definer set search_path=public as $$
declare term text:=lower(trim(coalesce(search_text,'')));
begin
  if auth.uid() is null or (not public.is_admin() and (not public.member_has_current_dues_access() or not exists(select 1 from public.member_profiles where user_id=auth.uid() and profile_status='active'))) then
    raise exception 'Current dues access and active membership required' using errcode='42501';
  end if;
  return query select p.user_id,trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,''))),
    p.pcn_number,p.premise_name,p.premise_address,p.zone,p.lga,p.lcda,p.practice_type,p.practice_role,p.has_emblem
  from public.member_profiles p where p.profile_status='active'
    and (coalesce(zone_filter,'')='' or lower(p.zone)=lower(trim(zone_filter)))
    and (coalesce(lga_filter,'')='' or lower(p.lga)=lower(trim(lga_filter)))
    and (coalesce(lcda_filter,'')='' or lower(p.lcda)=lower(trim(lcda_filter)))
    and (coalesce(practice_filter,'')='' or p.practice_type=practice_filter)
    and (term='' or strpos(lower(concat_ws(' ',p.first_name,p.middle_names,p.surname,p.pcn_number,p.premise_name,p.premise_address,p.zone,p.lga,p.lcda)),term)>0)
  order by p.surname,p.first_name,p.user_id
  limit greatest(1,least(coalesce(page_size,25),100)) offset greatest(coalesce(page_offset,0),0);
end $$;
revoke all on function public.search_member_directory(text,text,text,text,integer,integer,text) from public,anon;
grant execute on function public.search_member_directory(text,text,text,text,integer,integer,text) to authenticated;

create or replace function public.member_accessible_zones()
returns text[] language plpgsql stable security definer set search_path=public as $$
declare result text[];
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if not public.member_has_current_dues_access() then raise exception 'Current dues access is required' using errcode='42501'; end if;
  if public.has_state_dues_access() or public.is_admin() then
    select coalesce(array_agg(z.zone order by z.zone),'{}'::text[]) into result
      from (select distinct trim(zone) zone from public.member_profiles where profile_status='active' and trim(zone)<>'') z;
  else
    select coalesce(array_agg(z.zone order by z.zone),'{}'::text[]) into result from (
      select distinct trim(p.zone) zone from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active' and trim(p.zone)<>''
      union select distinct trim(l.zone) zone from public.member_zone_leaders l where l.user_id=auth.uid() and l.active and trim(l.zone)<>'') z;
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
  if not public.member_has_current_dues_access() then raise exception 'Current dues access is required' using errcode='42501'; end if;
  if normalized_zone='' then raise exception 'Choose a zone'; end if;
  if not public.has_state_dues_access() and not public.is_admin()
    and not exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active' and lower(trim(p.zone))=normalized_zone)
    and not exists(select 1 from public.member_zone_leaders l where l.user_id=auth.uid() and l.active and lower(trim(l.zone))=normalized_zone)
  then raise exception 'This zone page is not available to your account' using errcode='42501'; end if;
  select count(*)::integer into member_count from public.member_profiles p where p.profile_status='active' and lower(trim(p.zone))=normalized_zone;
  select jsonb_build_object(
    'zone',max(trim(p.zone)),
    'active_member_count',(select count(*) from public.member_profiles m where m.profile_status='active' and lower(trim(m.zone))=normalized_zone),
    'member_count',member_count,
    'leaders',coalesce((select jsonb_agg(jsonb_build_object('user_id',l.user_id,'full_name',trim(concat_ws(' ',nullif(m.first_name,''),nullif(m.middle_names,''),nullif(m.surname,'')))) order by m.surname,m.first_name) from public.member_zone_leaders l join public.member_profiles m on m.user_id=l.user_id where l.active and lower(trim(l.zone))=normalized_zone and m.profile_status='active'),'[]'::jsonb),
    'members',coalesce((select jsonb_agg(to_jsonb(rows) order by rows.surname,rows.first_name) from (
      select p2.user_id,p2.first_name,p2.surname,trim(concat_ws(' ',nullif(p2.first_name,''),nullif(p2.middle_names,''),nullif(p2.surname,''))) full_name,
        p2.pcn_number,p2.premise_name,p2.premise_address,p2.lga,p2.lcda,p2.practice_type,p2.practice_role,p2.has_emblem
      from public.member_profiles p2 where p2.profile_status='active' and lower(trim(p2.zone))=normalized_zone
      order by p2.surname,p2.first_name,p2.user_id limit take_count offset skip_count) rows),'[]'::jsonb),
    'has_more',member_count>skip_count+take_count
  ) into result from public.member_profiles p where p.profile_status='active' and lower(trim(p.zone))=normalized_zone;
  if result is null then raise exception 'No active members are assigned to this zone'; end if;
  return result;
end $$;
revoke all on function public.member_zone_page(text,integer,integer) from public,anon;
grant execute on function public.member_zone_page(text,integer,integer) to authenticated;

create or replace function public.member_digital_id()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if not public.member_has_current_dues_access() then raise exception 'Current dues access is required' using errcode='42501'; end if;
  select jsonb_build_object('token',digital_id_token,'member_name',trim(concat_ws(' ',nullif(first_name,''),nullif(middle_names,''),nullif(surname,''))),
    'pcn_number',pcn_number,'member_class',member_class,'zone',zone,'practice_type',practice_type,'profile_status',profile_status)
  into result from public.member_profiles where user_id=auth.uid() and profile_status='active';
  if result is null then raise exception 'An active member profile is required' using errcode='42501'; end if;
  return result;
end $$;
revoke all on function public.member_digital_id() from public,anon;
grant execute on function public.member_digital_id() to authenticated;

DROP POLICY IF EXISTS "Current dues access required for jobs" ON public.member_jobs;
create policy "Current dues access required for jobs" on public.member_jobs as restrictive
  for all to authenticated using(public.member_has_current_dues_access()) with check(public.member_has_current_dues_access());
DROP POLICY IF EXISTS "Current dues access required for member programmes" ON public.member_programme_affiliations;
create policy "Current dues access required for member programmes" on public.member_programme_affiliations as restrictive
  for all to authenticated using(public.member_has_current_dues_access()) with check(public.member_has_current_dues_access());
DROP POLICY IF EXISTS "Current dues access required for event registrations" ON public.member_event_registrations;
create policy "Current dues access required for event registrations" on public.member_event_registrations as restrictive
  for all to authenticated using(public.member_has_current_dues_access()) with check(public.member_has_current_dues_access());
DROP POLICY IF EXISTS "Current dues access required for event attendance" ON public.member_event_attendance;
create policy "Current dues access required for event attendance" on public.member_event_attendance as restrictive
  for all to authenticated using(public.member_has_current_dues_access()) with check(public.member_has_current_dues_access());
DROP POLICY IF EXISTS "Current dues access required for event certificates" ON public.member_event_certificates;
create policy "Current dues access required for event certificates" on public.member_event_certificates as restrictive
  for all to authenticated using(public.member_has_current_dues_access()) with check(public.member_has_current_dues_access());
create or replace function public.member_event_certificate(target_event uuid,certificate_kind text default 'participation')
returns table(certificate_number text,certificate_type text,event_title text,event_type text,member_name text,pcn_number text,starts_at timestamptz,credit_points numeric,issued_at timestamptz)
language sql stable security definer set search_path=public as $$
  select c.certificate_number,c.certificate_type,e.title,e.event_type,trim(concat_ws(' ',nullif(m.first_name,''),nullif(m.middle_names,''),nullif(m.surname,''))),m.pcn_number,e.starts_at,e.credit_points,c.issued_at
  from public.member_event_certificates c join public.member_events e on e.id=c.event_id join public.member_profiles m on m.user_id=c.user_id
  where public.member_has_current_dues_access() and c.event_id=target_event and c.user_id=auth.uid() and c.certificate_type=certificate_kind
$$;
revoke all on function public.member_event_certificate(uuid,text) from public,anon;
grant execute on function public.member_event_certificate(uuid,text) to authenticated;

create or replace function public.member_event_history()
returns table(event_id uuid,title text,event_type text,starts_at timestamptz,checked_in_at timestamptz,zone text)
language sql stable security definer set search_path=public as $$
  select e.id,e.title,e.event_type,e.starts_at,a.checked_in_at,p.zone
  from public.member_event_attendance a join public.member_events e on e.id=a.event_id
    join public.member_profiles p on p.user_id=a.user_id
  where public.member_has_current_dues_access() and a.user_id=auth.uid() and p.profile_status='active'
  order by a.checked_in_at desc
$$;
revoke all on function public.member_event_history() from public,anon;
grant execute on function public.member_event_history() to authenticated;
