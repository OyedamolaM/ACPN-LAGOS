create table if not exists public.preconference_survey_activity (
  session_id uuid primary key,
  visited_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);

alter table public.preconference_survey_activity enable row level security;
revoke all on public.preconference_survey_activity from anon, authenticated;
grant insert (session_id) on public.preconference_survey_activity to anon;

create or replace function public.record_preconference_survey_activity(p_session_id uuid, p_event text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_event = 'visit' then
    insert into public.preconference_survey_activity (session_id)
    values (p_session_id)
    on conflict (session_id) do nothing;
  elsif p_event = 'start' then
    insert into public.preconference_survey_activity (session_id, started_at)
    values (p_session_id, now())
    on conflict (session_id) do update
      set started_at = coalesce(public.preconference_survey_activity.started_at, excluded.started_at);
  elsif p_event = 'complete' then
    insert into public.preconference_survey_activity (session_id, started_at, completed_at)
    values (p_session_id, now(), now())
    on conflict (session_id) do update
      set started_at = coalesce(public.preconference_survey_activity.started_at, excluded.started_at),
          completed_at = coalesce(public.preconference_survey_activity.completed_at, excluded.completed_at);
  else
    raise exception 'Invalid survey activity event' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.record_preconference_survey_activity(uuid, text) from public;
grant execute on function public.record_preconference_survey_activity(uuid, text) to anon;

create or replace function public.preconference_survey_funnel()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'visits', (select count(*) from public.preconference_survey_activity),
    'started', (select count(*) from public.preconference_survey_activity where started_at is not null),
    'completed', (select count(*) from public.preconference_survey_activity where completed_at is not null)
  );
end;
$$;

revoke all on function public.preconference_survey_funnel() from public;
grant execute on function public.preconference_survey_funnel() to authenticated;
