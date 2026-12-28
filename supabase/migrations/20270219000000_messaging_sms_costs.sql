alter table public.messaging_outbox
  add column if not exists provider_cost numeric(12,4);

create or replace function public.messaging_sms_cost_summary(target_campaign uuid)
returns jsonb language sql stable security invoker set search_path=public as $$
  select jsonb_build_object(
    'total', coalesce(sum(provider_cost), 0),
    'reported_count', count(provider_cost)
  )
  from public.messaging_outbox
  where campaign_id=target_campaign and channel='sms';
$$;

revoke all on function public.messaging_sms_cost_summary(uuid) from public, anon;
grant execute on function public.messaging_sms_cost_summary(uuid) to authenticated;
