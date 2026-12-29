-- Newly created Auth accounts must choose a new password after their first
-- successful sign-in. Existing accounts are left alone.
CREATE TABLE IF NOT EXISTS public.account_security_requirements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  password_changed_at timestamptz
);
alter table public.account_security_requirements enable row level security;
revoke all on public.account_security_requirements from public, anon, authenticated;

create or replace function public.track_new_account_password_change()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.account_security_requirements(user_id,must_change_password)
    values(new.id,true) on conflict(user_id) do nothing;
  return new;
end $$;

DROP TRIGGER IF EXISTS auth_user_requires_first_login_password_change ON auth.users;
create trigger auth_user_requires_first_login_password_change
  after insert on auth.users for each row execute function public.track_new_account_password_change();

create or replace function public.my_password_change_required()
returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select must_change_password from public.account_security_requirements where user_id=auth.uid()),false)
$$;
revoke all on function public.my_password_change_required() from public,anon;
grant execute on function public.my_password_change_required() to authenticated;
