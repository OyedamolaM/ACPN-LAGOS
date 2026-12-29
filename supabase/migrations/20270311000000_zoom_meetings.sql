-- Allow eligible ACPN meetings to run inside the portal using Zoom Video SDK.
-- Existing external meeting links remain supported for non-meeting events.
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid='public.member_events'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%access_scope%' loop
    execute format('alter table public.member_events drop constraint %I',c.conname);
  end loop;
end $$;
ALTER TABLE public.member_events DROP CONSTRAINT IF EXISTS member_events_access_scope_allowed;
ALTER TABLE public.member_events DROP CONSTRAINT IF EXISTS member_events_access_scope_allowed;
alter table public.member_events add constraint member_events_access_scope_allowed
  check(access_scope in ('all_members','zone','member_class','practice_role','official_role'));
ALTER TABLE public.member_events DROP CONSTRAINT IF EXISTS member_events_access_value_required;
ALTER TABLE public.member_events DROP CONSTRAINT IF EXISTS member_events_access_value_required;
alter table public.member_events add constraint member_events_access_value_required
  check(access_scope='all_members' or char_length(trim(access_value))>0);

do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid='public.member_events'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%meeting_url%' loop
    execute format('alter table public.member_events drop constraint %I',c.conname);
  end loop;
end $$;
ALTER TABLE public.member_events DROP CONSTRAINT IF EXISTS member_events_virtual_link_required;
ALTER TABLE public.member_events DROP CONSTRAINT IF EXISTS member_events_virtual_link_required;
alter table public.member_events add constraint member_events_virtual_link_required
  check(mode='physical' or event_type='meeting' or char_length(trim(meeting_url))>0);

create or replace function public.can_access_member_event(target_event uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(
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
  ) or (public.is_admin() and exists(select 1 from public.member_events where id=target_event));
$$;
revoke all on function public.can_access_member_event(uuid) from public,anon;
grant execute on function public.can_access_member_event(uuid) to authenticated;

create or replace function public.member_event_video_check_in(target_event uuid)
returns timestamptz language plpgsql security definer set search_path=public as $$
declare p public.member_profiles; e public.member_events; checked_at timestamptz;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into p from public.member_profiles where user_id=auth.uid() and profile_status='active';
  if not found then raise exception 'An active member profile is required' using errcode='42501'; end if;
  select * into e from public.member_events where id=target_event and status='published' and event_type='meeting' and mode in ('virtual','hybrid');
  if not found or not public.can_access_member_event(target_event) then raise exception 'This virtual meeting is not available to your account' using errcode='42501'; end if;
  if now()<e.starts_at-interval '30 minutes' or now()>e.ends_at then raise exception 'Meeting attendance is outside the check-in window'; end if;
  if e.registration_required and not exists(select 1 from public.member_event_registrations r where r.event_id=e.id and r.user_id=auth.uid() and r.status='registered') then
    raise exception 'Register for this meeting before joining';
  end if;
  insert into public.member_event_attendance(event_id,user_id,pcn_number)
    values(e.id,auth.uid(),p.pcn_number) on conflict(event_id,user_id) do nothing;
  select a.checked_in_at into checked_at from public.member_event_attendance a where a.event_id=e.id and a.user_id=auth.uid();
  return checked_at;
end $$;
revoke all on function public.member_event_video_check_in(uuid) from public,anon;
grant execute on function public.member_event_video_check_in(uuid) to authenticated;

-- Store Zoom's generated summary after its signed completion webhook arrives.
alter table public.member_events
  add column if not exists zoom_summary jsonb,
  add column if not exists zoom_summary_ready_at timestamptz;
