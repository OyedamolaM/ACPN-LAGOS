-- Allow the 2,500-member audience to be processed within one Lagos day.
-- Keep batch checkpoints, existing usage and safety pauses intact.
alter table public.messaging_email_controls
  alter column daily_limit set default 2500,
  alter column maximum_limit set default 2500;

update public.messaging_email_controls
set maximum_limit=greatest(maximum_limit,2500),
    daily_limit=2500,
    batch_size=100,
    review_minutes=5,
    warmup_enabled=false,
    updated_at=now()
where id;

update public.messaging_email_days
set allowance=2500
where day=(now() at time zone 'Africa/Lagos')::date;

insert into public.messaging_email_control_events(action,detail)
values ('allowance_2500',jsonb_build_object(
  'daily_limit',2500,
  'note','Configured for the 2,500-member audience. Usage and batch checkpoints preserved.'
)) ON CONFLICT DO NOTHING;
