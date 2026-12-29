-- Persistent login throttling shared across app instances. Keys are HMACed in
-- the server before reaching this table, so raw identifiers and IP addresses
-- are never stored here.
CREATE TABLE IF NOT EXISTS public.member_login_attempt_limits (
  rate_key text primary key check(char_length(rate_key)=64),
  window_started_at timestamptz not null,
  attempts integer not null check(attempts>=0),
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS member_login_attempt_limits_updated on public.member_login_attempt_limits(updated_at);
alter table public.member_login_attempt_limits enable row level security;
revoke all on public.member_login_attempt_limits from public,anon,authenticated;
grant all on public.member_login_attempt_limits to service_role;

create or replace function public.member_login_rate_limit(target_key text, max_attempts integer default 8,
  window_seconds integer default 900, block_seconds integer default 900, clear_after_success boolean default false)
returns table(allowed boolean,retry_after_seconds integer)
language plpgsql security definer set search_path=public as $$
declare current_row public.member_login_attempt_limits; next_attempt integer; current_time timestamptz:=clock_timestamp();
begin
  if target_key !~ '^[0-9a-f]{64}$' or max_attempts not between 2 and 50
    or window_seconds not between 60 and 86400 or block_seconds not between 60 and 86400 then
    raise exception 'Invalid login throttling parameters';
  end if;
  if clear_after_success then
    delete from public.member_login_attempt_limits where rate_key=target_key;
    return query select true,0;
    return;
  end if;

  if random()<0.01 then
    delete from public.member_login_attempt_limits where updated_at<current_time-interval '48 hours';
  end if;

  insert into public.member_login_attempt_limits(rate_key,window_started_at,attempts)
    values(target_key,current_time,0) on conflict(rate_key) do nothing;
  select * into current_row from public.member_login_attempt_limits where rate_key=target_key for update;
  if current_row.blocked_until is not null and current_row.blocked_until>current_time then
    return query select false,greatest(1,ceil(extract(epoch from current_row.blocked_until-current_time))::integer);
    return;
  end if;
  if current_time-current_row.window_started_at>make_interval(secs=>window_seconds) then
    update public.member_login_attempt_limits set window_started_at=current_time,attempts=1,blocked_until=null,updated_at=current_time
      where rate_key=target_key;
    return query select true,0;
    return;
  end if;
  next_attempt:=current_row.attempts+1;
  update public.member_login_attempt_limits set attempts=next_attempt,
    blocked_until=case when next_attempt>=max_attempts then current_time+make_interval(secs=>block_seconds) else null end,
    updated_at=current_time where rate_key=target_key;
  return query select next_attempt<max_attempts,
    case when next_attempt>=max_attempts then block_seconds else 0 end;
end $$;
revoke all on function public.member_login_rate_limit(text,integer,integer,integer,boolean) from public,anon,authenticated;
grant execute on function public.member_login_rate_limit(text,integer,integer,integer,boolean) to service_role;

