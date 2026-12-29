-- Review email delivery between batches on the same day. No scheduler changes.
alter table public.messaging_email_controls
  ADD COLUMN IF NOT EXISTS batch_size integer not null default 100 check(batch_size between 10 and 500),
  ADD COLUMN IF NOT EXISTS review_minutes integer not null default 5 check(review_minutes between 1 and 60);
alter table public.messaging_email_controls alter column daily_limit set default 1000;
alter table public.messaging_email_controls alter column warmup_enabled set default false;
-- Upgrade untouched defaults; preserve any explicitly saved administrator policy.
update public.messaging_email_controls set daily_limit=least(1000,maximum_limit),warmup_enabled=false,updated_at=now()
  where not exists(select 1 from public.messaging_email_control_events where action='settings');
update public.messaging_email_days set allowance=(select daily_limit from public.messaging_email_controls where id)
  where day=(now() at time zone 'Africa/Lagos')::date;

CREATE TABLE IF NOT EXISTS public.messaging_email_batches (
  id uuid primary key default gen_random_uuid(),
  size integer not null check(size between 10 and 500),
  review_minutes integer not null check(review_minutes between 1 and 60),
  used integer not null default 0 check(used>=0 and used<=size),
  started_at timestamptz not null default now(),
  last_reserved_at timestamptz not null default now(),
  released_at timestamptz
);
CREATE unique INDEX IF NOT EXISTS messaging_one_open_email_batch on public.messaging_email_batches((true)) where released_at is null;
alter table public.messaging_outbox ADD COLUMN IF NOT EXISTS email_batch_id uuid references public.messaging_email_batches(id);
CREATE INDEX IF NOT EXISTS messaging_email_batch_messages on public.messaging_outbox(email_batch_id) where email_batch_id is not null;
alter table public.messaging_email_batches enable row level security;
revoke all on public.messaging_email_batches from public,anon,authenticated;
grant select on public.messaging_email_batches to authenticated;
grant all on public.messaging_email_batches to service_role;
DROP POLICY IF EXISTS "Member admins read email batch checks" ON public.messaging_email_batches;
create policy "Member admins read email batch checks" on public.messaging_email_batches for select to authenticated using(public.is_admin());

CREATE OR REPLACE FUNCTION public.messaging_email_batch_status()
returns jsonb language sql stable security invoker set search_path=public as $$
  select jsonb_build_object('id',b.id,'size',b.size,'used',b.used,
    'review_after',b.last_reserved_at+make_interval(mins=>b.review_minutes),
    'submitted',count(o.id) filter(where o.email_submitted_at is not null),
    'delivered',count(o.id) filter(where o.email_delivered_at is not null),
    'bounced',count(o.id) filter(where o.email_bounced_at is not null),
    'rejected',count(o.id) filter(where o.email_rejected_at is not null),
    'complaints',count(o.id) filter(where o.email_complained_at is not null),
    'in_flight',count(o.id) filter(where o.status='sending'),
    'failure_rate',coalesce(100.0*count(o.id) filter(where o.email_bounced_at is not null or o.email_rejected_at is not null)/nullif(count(o.id) filter(where o.email_submitted_at is not null),0),0),
    'complaint_rate',coalesce(100.0*count(o.id) filter(where o.email_complained_at is not null)/nullif(count(o.id) filter(where o.email_submitted_at is not null),0),0))
  from public.messaging_email_batches b left join public.messaging_outbox o on o.email_batch_id=b.id
  where b.released_at is null group by b.id;
$$;
revoke all on function public.messaging_email_batch_status() from public;
grant execute on function public.messaging_email_batch_status() to authenticated,service_role;

CREATE OR REPLACE FUNCTION public.messaging_email_check_batch()
returns void language plpgsql security definer set search_path=public as $$
declare s public.messaging_email_controls; b public.messaging_email_batches; m jsonb; reason text;
begin
  select * into s from public.messaging_email_controls where id for update;
  select * into b from public.messaging_email_batches where released_at is null for update;
  if not found or s.paused then return; end if;
  m:=public.messaging_email_batch_status();
  if (m->>'complaints')::integer>0 and (m->>'complaint_rate')::numeric>=s.complaint_percent then
    reason:='Spam complaints in the current email batch reached the threshold. Review before resuming.';
  elsif (m->>'submitted')::integer>=least(s.minimum_sample,b.size) and (m->>'failure_rate')::numeric>=s.bounce_percent then
    reason:='Bounces or provider rejections in the current email batch reached the threshold. Review before resuming.';
  end if;
  if reason is not null then
    update public.messaging_email_controls set paused=true,pause_reason=reason,updated_at=now() where id;
    insert into public.messaging_email_control_events(action,detail) values('batch_safety_pause',jsonb_build_object('reason',reason,'batch',m)) ON CONFLICT DO NOTHING;
  elsif b.used>=b.size and now()>=b.last_reserved_at+make_interval(mins=>b.review_minutes)
    and (m->>'in_flight')::integer=0 and (m->>'delivered')::integer>=ceil(b.used*0.8)
    and (m->>'failure_rate')::numeric<s.bounce_percent and (m->>'complaint_rate')::numeric<s.complaint_percent
  then
    update public.messaging_email_batches set released_at=now() where id=b.id;
    insert into public.messaging_email_control_events(action,detail) values('batch_passed',jsonb_build_object('batch',m)) ON CONFLICT DO NOTHING;
  end if;
end $$;
revoke all on function public.messaging_email_check_batch() from public,anon,authenticated;
grant execute on function public.messaging_email_check_batch() to service_role;

create or replace function public.messaging_claim_one()
returns setof public.messaging_outbox language plpgsql security definer set search_path=public as $$
declare s public.messaging_email_controls; d public.messaging_email_days; b public.messaging_email_batches; item public.messaging_outbox; email_ready boolean;
begin
  perform public.messaging_email_refresh();
  update public.messaging_outbox set status='review',error='Worker interrupted; check provider before resending.',updated_at=now()
    where status='sending' and last_attempt_at<now()-interval '10 minutes';
  perform public.messaging_email_check_batch();
  select * into s from public.messaging_email_controls where id;
  select * into d from public.messaging_email_days where day=(now() at time zone 'Africa/Lagos')::date;
  select * into b from public.messaging_email_batches where released_at is null;
  email_ready:=not s.paused and d.used<d.allowance and (b.id is null or b.used<b.size);
  update public.messaging_outbox o set status='suppressed',updated_at=now()
    where o.status='pending' and exists(select 1 from public.messaging_suppressions x where x.channel=o.channel and x.destination=o.destination);
  select q.* into item from public.messaging_outbox q join public.messaging_campaigns c on c.id=q.campaign_id
    where q.status='pending' and q.available_at<=now() and c.status='scheduled' and (q.channel<>'email' or email_ready)
    order by q.available_at,q.id limit 1 for update of q skip locked;
  if not found then return; end if;
  if item.channel='email' then
    if b.id is null then
      insert into public.messaging_email_batches(size,review_minutes) values(least(s.batch_size,s.daily_limit),s.review_minutes) returning * into b;
    end if;
    update public.messaging_email_days set used=used+1 where day=d.day;
    update public.messaging_email_batches set used=used+1,last_reserved_at=now() where id=b.id;
  end if;
  update public.messaging_outbox set status='sending',attempts=attempts+1,last_attempt_at=now(),updated_at=now(),
    email_batch_id=case when channel='email' then b.id else email_batch_id end
    where id=item.id returning * into item;
  return next item;
end $$;
revoke all on function public.messaging_claim_one() from public,anon,authenticated;
grant execute on function public.messaging_claim_one() to service_role;

create or replace function public.messaging_update_email_controls(action text, options jsonb default '{}', note text default '')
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
      batch_size=coalesce((options->>'batch_size')::integer,batch_size),review_minutes=coalesce((options->>'review_minutes')::integer,review_minutes),
      updated_at=now() where id;
    update public.messaging_email_days set allowance=(options->>'daily_limit')::integer where day=(now() at time zone 'Africa/Lagos')::date;
  elsif action in ('pause','resume') then
    if length(trim(note)) not between 10 and 500 then raise exception 'Enter a review note of 10–500 characters'; end if;
    update public.messaging_email_controls set paused=(action='pause'),pause_reason=case when action='pause' then trim(note) else null end,
      monitoring_since=case when action='resume' then now() else monitoring_since end,updated_at=now() where id;
    if action='resume' then
      update public.messaging_email_batches set released_at=now() where released_at is null;
    end if;
  else raise exception 'Unknown email control action'; end if;
  insert into public.messaging_email_control_events(actor,action,detail)
    values(auth.uid(),action,jsonb_build_object('options',options,'note',note,'previous',to_jsonb(s))) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.messaging_update_email_controls(text,jsonb,text) from public;
grant execute on function public.messaging_update_email_controls(text,jsonb,text) to authenticated;
