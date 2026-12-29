grant update (
  title, subject, body, channels, zone, whatsapp_template_name,
  whatsapp_template_language, whatsapp_variables, scheduled_at,
  email_banner_url, email_cta_label, email_cta_url
) on public.messaging_campaigns to authenticated;

drop policy if exists "Admins edit message drafts" on public.messaging_campaigns;
DROP POLICY IF EXISTS "Admins edit message drafts" ON public.messaging_campaigns;
create policy "Admins edit message drafts" on public.messaging_campaigns
  for update to authenticated
  using (public.is_admin() and status = 'draft')
  with check (public.is_admin() and status = 'draft');

grant update (phone) on public.messaging_contacts to authenticated;
drop policy if exists "Admins edit member phone numbers" on public.messaging_contacts;
DROP POLICY IF EXISTS "Admins edit member phone numbers" ON public.messaging_contacts;
create policy "Admins edit member phone numbers" on public.messaging_contacts
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.messaging_reschedule_campaign(campaign uuid, next_time timestamptz)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
  if next_time <= now() then raise exception 'Choose a future time'; end if;
  update public.messaging_campaigns set scheduled_at=next_time
    where id=campaign and status='scheduled';
  if not found then raise exception 'Only scheduled messages can be changed'; end if;
  update public.messaging_outbox set available_at=next_time, updated_at=now()
    where campaign_id=campaign and status='pending';
end $$;
revoke all on function public.messaging_reschedule_campaign(uuid,timestamptz) from public,anon;
grant execute on function public.messaging_reschedule_campaign(uuid,timestamptz) to authenticated;
