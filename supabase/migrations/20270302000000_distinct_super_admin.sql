-- Keep existing administrators operational, while giving the first existing
-- administrator a separate Super Admin marker for governance assignments.
CREATE TABLE IF NOT EXISTS public.super_admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.super_admin_roles enable row level security;
revoke all on public.super_admin_roles from public, anon, authenticated;
grant select on public.super_admin_roles to authenticated;
DROP POLICY IF EXISTS "Super admins can see their own marker" ON public.super_admin_roles;
create policy "Super admins can see their own marker"
  on public.super_admin_roles for select to authenticated using (user_id=auth.uid());

do $$
declare first_admin uuid;
begin
  select user_id into first_admin from public.admin_roles where role='admin'
    order by created_at, user_id limit 1;
  if first_admin is null then
    raise exception 'No existing admin account found to bootstrap the first Super Admin.';
  end if;
  insert into public.super_admin_roles(user_id) values(first_admin) on conflict(user_id) do nothing;
end $$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select auth.uid() is not null and exists(
  select 1 from public.super_admin_roles where user_id=auth.uid()
) $$;
revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated;

DROP POLICY IF EXISTS "Super admins can review administrator role assignments" ON public.admin_roles;
create policy "Super admins can review administrator role assignments"
  on public.admin_roles for select to authenticated using (public.is_super_admin());

create or replace function public.set_member_admin_role(target_user uuid, enabled boolean)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
  if target_user is null then raise exception 'Choose an account'; end if;
  if enabled then
    if not exists(select 1 from public.member_profiles where user_id=target_user and profile_status='active') then
      raise exception 'Administrator must be an active member';
    end if;
    if exists(select 1 from public.admin_roles where user_id=target_user and role<>'admin') then
      raise exception 'This account already has a different administrator role';
    end if;
    insert into public.admin_roles(user_id,role) values(target_user,'admin')
      on conflict(user_id) do nothing;
  else
    if exists(select 1 from public.super_admin_roles where user_id=target_user) then
      raise exception 'The Super Admin account must keep its administrator access';
    end if;
    delete from public.admin_roles where user_id=target_user and role='admin';
  end if;
end $$;
revoke all on function public.set_member_admin_role(uuid,boolean) from public, anon;
grant execute on function public.set_member_admin_role(uuid,boolean) to authenticated;
