-- A meeting QR code identifies the event. The signed-in member identity and
-- saved PCN profile identify the attendee; attendance remains per member/event.
create or replace function public.member_event_qr_check_in(target_event uuid)
returns table(event_title text,member_name text,premise_name text,zone text,checked_in_at timestamptz)
language plpgsql security invoker set search_path=public as $$
declare saved_pcn text;
begin
  select p.pcn_number into saved_pcn from public.member_profiles p
    where p.user_id=auth.uid() and p.profile_status='active';
  if saved_pcn is null then raise exception 'An active member profile is required to check in' using errcode='42501'; end if;
  return query select * from public.member_event_check_in(target_event,saved_pcn);
end $$;
revoke all on function public.member_event_qr_check_in(uuid) from public,anon;
grant execute on function public.member_event_qr_check_in(uuid) to authenticated;

-- Executive officers can manage meeting schedules; payment and receipt tools
-- remain administrator-only.
create or replace function public.can_manage_member_meetings()
returns boolean language sql stable security definer set search_path=public as $$
  select public.is_admin() or exists(
    select 1 from public.member_official_roles r
      where r.user_id=auth.uid() and r.role='executive' and r.active
  )
$$;
revoke all on function public.can_manage_member_meetings() from public,anon;
grant execute on function public.can_manage_member_meetings() to authenticated;
drop policy if exists "Admins create member events" on public.member_events;
drop policy if exists "Admins update member events" on public.member_events;
DROP POLICY IF EXISTS "Admins and executives create member events" ON public.member_events;
create policy "Admins and executives create member events" on public.member_events
  for insert to authenticated with check(public.can_manage_member_meetings() and created_by=auth.uid());
DROP POLICY IF EXISTS "Admins and executives update member events" ON public.member_events;
create policy "Admins and executives update member events" on public.member_events
  for update to authenticated using(public.can_manage_member_meetings()) with check(public.can_manage_member_meetings());
