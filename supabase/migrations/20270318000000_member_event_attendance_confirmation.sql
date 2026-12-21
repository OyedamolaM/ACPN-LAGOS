-- Let the signed-in member verify their PCN and view the identity details
-- that will be attached to attendance before they submit the check-in.
create or replace function public.member_event_check_in_preview(target_event uuid,entered_pcn text)
returns table(event_title text,member_name text,premise_name text,zone text,lga text)
language plpgsql stable security definer set search_path=public as $$
declare p public.member_profiles; e public.member_events; normalized text;
begin
  if auth.uid() is null then raise exception 'Sign in to check in' using errcode='42501'; end if;
  select * into p from public.member_profiles where user_id=auth.uid() and profile_status='active';
  if not found then raise exception 'Not registered as an active member. Contact ACPN Lagos.'; end if;
  normalized:=regexp_replace(lower(trim(coalesce(entered_pcn,''))),'[^a-z0-9]','','g');
  if normalized='' or normalized<>regexp_replace(lower(p.pcn_number),'[^a-z0-9]','','g') then
    raise exception 'PCN number was not found on your active member profile. Contact ACPN Lagos.';
  end if;
  select * into e from public.member_events where id=target_event and status='published';
  if not found or not public.can_access_member_event(target_event) then raise exception 'Event not found or not available to your member account'; end if;
  if now()<e.starts_at or now()>e.ends_at then raise exception 'Attendance is only open during the event'; end if;
  if e.registration_required and not exists(select 1 from public.member_event_registrations r where r.event_id=e.id and r.user_id=auth.uid() and r.status='registered') then
    raise exception 'Register for this event before marking attendance';
  end if;
  if exists(select 1 from public.member_event_attendance a where a.event_id=e.id and a.user_id=auth.uid()) then
    raise exception 'Your attendance for this event is already recorded';
  end if;
  return query select e.title,trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,''))),p.premise_name,p.zone,p.lga;
end $$;
revoke all on function public.member_event_check_in_preview(uuid,text) from public,anon;
grant execute on function public.member_event_check_in_preview(uuid,text) to authenticated;

-- QR links now open the PCN lookup and confirmation flow in the portal.
-- Disable the previous one-step RPC so an old client cannot skip that screen.
revoke all on function public.member_event_qr_check_in(uuid) from public,anon,authenticated;
