-- Store approved Meta WhatsApp template names and locale per campaign.
-- Existing Termii template IDs are retained for historical campaign review.
alter table public.messaging_campaigns
  ADD COLUMN IF NOT EXISTS whatsapp_template_name text not null default '' check(length(whatsapp_template_name)<=200),
  ADD COLUMN IF NOT EXISTS whatsapp_template_language text not null default 'en_US' check(length(whatsapp_template_language) between 2 and 20);

revoke insert (title,subject,body,channels,zone,whatsapp_template_id,whatsapp_variables,scheduled_at)
  on public.messaging_campaigns from authenticated;
revoke insert on public.messaging_campaigns from authenticated;
grant insert (title,subject,body,channels,zone,whatsapp_template_name,whatsapp_template_language,whatsapp_variables,scheduled_at)
  on public.messaging_campaigns to authenticated;

create or replace function public.messaging_launch_campaign(campaign uuid, expected_count integer)
returns integer language plpgsql security definer set search_path=public as $$
declare c public.messaging_campaigns; n integer;
begin
  if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
  select * into c from public.messaging_campaigns where id=campaign for update;
  if not found or c.status<>'draft' then raise exception 'Campaign is not a draft'; end if;
  if 'whatsapp'=any(c.channels) and c.whatsapp_template_name='' then raise exception 'WhatsApp template required'; end if;
  insert into public.messaging_outbox(campaign_id,contact_id,full_name,zone,channel,destination,available_at)
  select distinct on(ch,dest) c.id,t.id,t.full_name,t.zone,ch,dest,c.scheduled_at
  from public.messaging_contacts t cross join unnest(c.channels) ch
  cross join lateral(select case when ch='email' then t.email else t.phone end as dest) d
  where (c.zone='' or lower(t.zone)=lower(c.zone)) and ch=any(t.channels) and dest is not null
    and not exists(select 1 from public.messaging_suppressions s where s.channel=ch and s.destination=dest)
  order by ch,dest,t.updated_at desc;
  get diagnostics n=row_count;
  if n=0 then raise exception 'No eligible recipients. Import contacts and enable the selected channels first.'; end if;
  if n<>expected_count then raise exception 'The audience changed. Review the recipient count again before scheduling.'; end if;
  update public.messaging_campaigns set status='scheduled' where id=c.id;
  return n;
end $$;
