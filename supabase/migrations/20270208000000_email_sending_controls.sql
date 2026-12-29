-- Email-only limits and feedback controls. No scheduler or Vault changes.
alter table public.messaging_outbox
  ADD COLUMN IF NOT EXISTS email_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_bounced_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_complained_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_reported_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_rejected_at timestamptz;
update public.messaging_outbox set email_submitted_at=last_attempt_at,
  email_delivered_at=case when status='delivered' then updated_at end,
  email_bounced_at=case when error in ('Brevo: hard_bounce','Brevo: hardBounce','Brevo: invalid','Brevo: invalid_email') then updated_at end,
  email_complained_at=case when error='Brevo: spam' then updated_at end,
  email_reported_at=case when status in ('delivered','failed') then updated_at end,
  email_rejected_at=case when error in ('Brevo: blocked','Brevo: error') then updated_at end
  where channel='email' and provider_id is not null;
CREATE INDEX IF NOT EXISTS messaging_email_submitted on public.messaging_outbox(email_submitted_at) where channel='email';

CREATE TABLE IF NOT EXISTS public.messaging_email_controls (
  id boolean primary key default true check(id),
  daily_limit integer not null default 100 check(daily_limit between 10 and 10000),
  maximum_limit integer not null default 2000 check(maximum_limit between 10 and 10000),
  warmup_enabled boolean not null default true,
  growth_percent integer not null default 25 check(growth_percent between 1 and 100),
  minimum_sample integer not null default 20 check(minimum_sample between 10 and 1000),
  bounce_percent numeric not null default 2 check(bounce_percent between 0.1 and 10),
  complaint_percent numeric not null default 0.1 check(complaint_percent between 0.01 and 1),
  paused boolean not null default false,
  pause_reason text,
  monitoring_since timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(daily_limit<=maximum_limit)
);
insert into public.messaging_email_controls(id) values(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.messaging_email_days (
  day date primary key,
  allowance integer not null check(allowance between 10 and 10000),
  used integer not null default 0 check(used>=0),
  increased boolean not null default false
);
CREATE TABLE IF NOT EXISTS public.messaging_email_control_events (
  id uuid primary key default gen_random_uuid(),
  actor uuid references auth.users(id),
  action text not null,
  detail jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.messaging_email_controls enable row level security;
alter table public.messaging_email_days enable row level security;
alter table public.messaging_email_control_events enable row level security;
revoke all on public.messaging_email_controls,public.messaging_email_days,public.messaging_email_control_events from public,anon,authenticated;
grant select on public.messaging_email_controls,public.messaging_email_days,public.messaging_email_control_events to authenticated;
grant all on public.messaging_email_controls,public.messaging_email_days,public.messaging_email_control_events to service_role;
DROP POLICY IF EXISTS "Member admins read email controls" ON public.messaging_email_controls;
create policy "Member admins read email controls" on public.messaging_email_controls for select to authenticated using(public.is_admin());
DROP POLICY IF EXISTS "Member admins read daily email usage" ON public.messaging_email_days;
create policy "Member admins read daily email usage" on public.messaging_email_days for select to authenticated using(public.is_admin());
DROP POLICY IF EXISTS "Member admins read email control history" ON public.messaging_email_control_events;
create policy "Member admins read email control history" on public.messaging_email_control_events for select to authenticated using(public.is_admin());

CREATE OR REPLACE FUNCTION public.messaging_email_metrics(since_time timestamptz)
returns jsonb language sql stable security invoker set search_path=public as $$
  select jsonb_build_object('submitted',count(*),
    'delivered',count(*) filter(where email_delivered_at is not null),
    'bounced',count(*) filter(where email_bounced_at is not null),
    'complaints',count(*) filter(where email_complained_at is not null),
    'rejected',count(*) filter(where email_rejected_at is not null),
    'reported',count(*) filter(where email_reported_at is not null),
    'bounce_rate',coalesce(round(100.0*count(*) filter(where email_bounced_at is not null)/nullif(count(*),0),3),0),
    'complaint_rate',coalesce(round(100.0*count(*) filter(where email_complained_at is not null)/nullif(count(*),0),3),0),
    'failure_rate',coalesce(round(100.0*count(*) filter(where email_bounced_at is not null or email_rejected_at is not null)/nullif(count(*),0),3),0),
    'missing_old_reports',count(*) filter(where email_submitted_at<now()-interval '24 hours' and email_reported_at is null))
  from public.messaging_outbox where channel='email' and email_submitted_at>=since_time;
$$;
revoke all on function public.messaging_email_metrics(timestamptz) from public;
grant execute on function public.messaging_email_metrics(timestamptz) to authenticated,service_role;

CREATE OR REPLACE FUNCTION public.messaging_email_refresh()
returns void language plpgsql security definer set search_path=public as $$
declare s public.messaging_email_controls; m jsonb; reason text; today date := (now() at time zone 'Africa/Lagos')::date;
  previous_submitted bigint; previous_reported bigint; grew boolean := false;
begin
  -- Held until the caller commits, serializing quota reservations across workers.
  select * into s from public.messaging_email_controls where id for update;
  m := public.messaging_email_metrics(greatest(s.monitoring_since,now()-interval '7 days'));
  if not s.paused then
    if (m->>'complaints')::integer>0 and (m->>'complaint_rate')::numeric>=s.complaint_percent then
      reason := 'Spam complaint rate reached the configured threshold. Review recipients and content before resuming.';
    elsif (m->>'submitted')::integer>=s.minimum_sample and (m->>'failure_rate')::numeric>=s.bounce_percent then
      reason := 'Hard-bounce or provider rejection rate reached the configured threshold. Review provider reports and correct the cause before resuming.';
    elsif (m->>'missing_old_reports')::integer>=s.minimum_sample then
      reason := 'Delivery reports are missing for emails older than 24 hours. Check the Brevo webhook before resuming.';
    end if;
    if reason is not null then
      update public.messaging_email_controls set paused=true,pause_reason=reason,updated_at=now() where id returning * into s;
      insert into public.messaging_email_control_events(action,detail) values('automatic_pause',jsonb_build_object('reason',reason,'metrics',m)) ON CONFLICT DO NOTHING;
    end if;
  end if;
  if not exists(select 1 from public.messaging_email_days where day=today) then
    select count(*), count(*) filter(where email_delivered_at is not null)
      into previous_submitted,previous_reported from public.messaging_outbox
      where channel='email' and (email_submitted_at at time zone 'Africa/Lagos')::date=today-1 and email_submitted_at>=s.monitoring_since;
    if s.warmup_enabled and not s.paused and previous_submitted>=s.minimum_sample
      and previous_reported>=previous_submitted*0.8
      and (m->>'failure_rate')::numeric<s.bounce_percent and (m->>'complaint_rate')::numeric<s.complaint_percent
      and exists(select 1 from public.messaging_email_days where day=today-1)
    then
      update public.messaging_email_controls set daily_limit=least(maximum_limit,ceil(daily_limit*(1+growth_percent/100.0))::integer),updated_at=now()
        where id returning * into s;
      grew := true;
      insert into public.messaging_email_control_events(action,detail) values('daily_increase',jsonb_build_object('day',today,'allowance',s.daily_limit)) ON CONFLICT DO NOTHING;
    end if;
    insert into public.messaging_email_days(day,allowance,used,increased)
      values(today,s.daily_limit,(select count(*) from public.messaging_outbox where channel='email' and (last_attempt_at at time zone 'Africa/Lagos')::date=today),grew) ON CONFLICT DO NOTHING;
  else
    update public.messaging_email_days set allowance=s.daily_limit where day=today;
  end if;
end $$;
revoke all on function public.messaging_email_refresh() from public,anon,authenticated;
grant execute on function public.messaging_email_refresh() to service_role;

create or replace function public.messaging_claim_one()
returns setof public.messaging_outbox language plpgsql security definer set search_path=public as $$
declare s public.messaging_email_controls; d public.messaging_email_days; item public.messaging_outbox;
begin
  perform public.messaging_email_refresh();
  select * into s from public.messaging_email_controls where id;
  select * into d from public.messaging_email_days where day=(now() at time zone 'Africa/Lagos')::date;
  update public.messaging_outbox set status='review',error='Worker interrupted; check provider before resending.',updated_at=now()
    where status='sending' and last_attempt_at<now()-interval '10 minutes';
  update public.messaging_outbox o set status='suppressed',updated_at=now()
    where o.status='pending' and exists(select 1 from public.messaging_suppressions x where x.channel=o.channel and x.destination=o.destination);
  select q.* into item from public.messaging_outbox q join public.messaging_campaigns c on c.id=q.campaign_id
    where q.status='pending' and q.available_at<=now() and c.status='scheduled'
      and (q.channel<>'email' or (not s.paused and d.used<d.allowance))
    order by q.available_at,q.id limit 1 for update of q skip locked;
  if not found then return; end if;
  if item.channel='email' then update public.messaging_email_days set used=used+1 where day=d.day; end if;
  update public.messaging_outbox set status='sending',attempts=attempts+1,last_attempt_at=now(),updated_at=now()
    where id=item.id returning * into item;
  return next item;
end $$;
revoke all on function public.messaging_claim_one() from public,anon,authenticated;
grant execute on function public.messaging_claim_one() to service_role;

CREATE OR REPLACE FUNCTION public.messaging_email_status()
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare s public.messaging_email_controls; d public.messaging_email_days; today date := (now() at time zone 'Africa/Lagos')::date;
begin
  select * into s from public.messaging_email_controls where id;
  if not found then return null; end if;
  select * into d from public.messaging_email_days where day=today;
  return jsonb_build_object('settings',to_jsonb(s),'day',today,
    'allowance',coalesce(d.allowance,s.daily_limit),'used',coalesce(d.used,0),
    'remaining',greatest(coalesce(d.allowance,s.daily_limit)-coalesce(d.used,0),0),
    'sent_today',(select count(*) from public.messaging_outbox where channel='email' and (email_submitted_at at time zone 'Africa/Lagos')::date=today),
    'queued',(select count(*) from public.messaging_outbox o join public.messaging_campaigns c on c.id=o.campaign_id where o.channel='email' and o.status='pending' and c.status='scheduled'),
    'next_reset',((today+1)::timestamp at time zone 'Africa/Lagos'),
    'metrics',public.messaging_email_metrics(greatest(s.monitoring_since,now()-interval '7 days')));
end $$;
revoke all on function public.messaging_email_status() from public;
grant execute on function public.messaging_email_status() to authenticated;

CREATE OR REPLACE FUNCTION public.messaging_update_email_controls(action text, options jsonb default '{}', note text default '')
returns void language plpgsql security definer set search_path=public as $$
declare s public.messaging_email_controls;
begin
  if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
  select * into s from public.messaging_email_controls where id for update;
  if action='settings' then
    update public.messaging_email_controls set daily_limit=(options->>'daily_limit')::integer,
      maximum_limit=(options->>'maximum_limit')::integer,warmup_enabled=(options->>'warmup_enabled')::boolean,
      growth_percent=(options->>'growth_percent')::integer,minimum_sample=(options->>'minimum_sample')::integer,
      bounce_percent=(options->>'bounce_percent')::numeric,complaint_percent=(options->>'complaint_percent')::numeric,
      updated_at=now() where id;
    update public.messaging_email_days set allowance=(options->>'daily_limit')::integer where day=(now() at time zone 'Africa/Lagos')::date;
  elsif action in ('pause','resume') then
    if length(trim(note)) not between 10 and 500 then raise exception 'Enter a review note of 10–500 characters'; end if;
    update public.messaging_email_controls set paused=(action='pause'),pause_reason=case when action='pause' then trim(note) else null end,
      monitoring_since=case when action='resume' then now() else monitoring_since end,updated_at=now() where id;
    -- Resuming never resets daily usage or removes any suppression.
  else raise exception 'Unknown email control action'; end if;
  insert into public.messaging_email_control_events(actor,action,detail)
    values(auth.uid(),action,jsonb_build_object('options',options,'note',note,'previous',to_jsonb(s))) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.messaging_update_email_controls(text,jsonb,text) from public;
grant execute on function public.messaging_update_email_controls(text,jsonb,text) to authenticated;

CREATE OR REPLACE FUNCTION public.messaging_record_email_event(outbox_id uuid, report_email text, event text, provider_reference text default null)
returns void language plpgsql security definer set search_path=public as $$
declare item public.messaging_outbox; is_bounce boolean; is_complaint boolean; suppress boolean; next_status text;
begin
  -- Same lock ordering as claims: controls first, then outbox.
  perform 1 from public.messaging_email_controls where id for update;
  select * into item from public.messaging_outbox where id=outbox_id and channel='email' and destination=lower(report_email) for update;
  if not found then return; end if;
  is_bounce := event in ('hard_bounce','hardBounce','invalid','invalid_email');
  is_complaint := event='spam';
  suppress := is_bounce or is_complaint or event='unsubscribed';
  if suppress then
    insert into public.messaging_suppressions(channel,destination) values('email',item.destination) on conflict do nothing;
  end if;
  next_status := case when event='delivered' then 'delivered' when suppress or event in ('blocked','error') then 'failed' else item.status end;
  if item.status in ('cancelled','suppressed') or (item.status='failed' and next_status='delivered') then next_status:=item.status; end if;
  if event='delivered' or suppress or event in ('blocked','error') then
    update public.messaging_outbox set status=next_status,provider_id=coalesce(provider_reference,provider_id),
      email_submitted_at=coalesce(email_submitted_at,last_attempt_at,now()),
      email_delivered_at=case when event='delivered' then coalesce(email_delivered_at,now()) else email_delivered_at end,
      email_bounced_at=case when is_bounce then coalesce(email_bounced_at,now()) else email_bounced_at end,
      email_complained_at=case when is_complaint then coalesce(email_complained_at,now()) else email_complained_at end,
      email_reported_at=coalesce(email_reported_at,now()),
      email_rejected_at=case when event in ('blocked','error') then coalesce(email_rejected_at,now()) else email_rejected_at end,
      error=case when next_status='failed' then 'Brevo: '||event when next_status='delivered' then null else error end,updated_at=now()
      where id=item.id;
  end if;
  perform public.messaging_email_refresh();
end $$;
revoke all on function public.messaging_record_email_event(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.messaging_record_email_event(uuid,text,text,text) to service_role;
