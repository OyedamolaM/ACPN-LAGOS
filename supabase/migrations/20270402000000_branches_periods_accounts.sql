-- Additive only: no existing rows are changed or deleted.

-- Block a repeat payment once state dues are recorded as paid (previously needed all three levies).
create or replace function public.block_recorded_dues_payment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from public.member_roster_levies l
    join public.member_registry_2026 r on r.pcn_number = l.pcn_number
    where r.claimed_user_id = new.user_id and l.membership_year = new.membership_year and l.state_paid
      and lower(regexp_replace(l.premise_name,'[^a-zA-Z0-9]','','g'))
        = lower(regexp_replace(coalesce(new.pharmacy_name,''),'[^a-zA-Z0-9]','','g'))
  ) then
    raise exception 'State dues are already recorded as paid for this pharmacy and year';
  end if;
  return new;
end; $$;

-- Businesses sit above member_pharmacies, which stay as the branches.
CREATE TABLE IF NOT EXISTS public.pharmacy_businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0)
);
alter table public.member_pharmacies ADD COLUMN IF NOT EXISTS business_id uuid references public.pharmacy_businesses(id);
alter table public.pharmacy_businesses enable row level security;
DROP POLICY IF EXISTS "Admins manage businesses" ON public.pharmacy_businesses;
create policy "Admins manage businesses" on public.pharmacy_businesses for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

CREATE OR REPLACE FUNCTION public.admin_link_branches(branch_ids uuid[], business_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare made uuid;
begin
  if not public.is_admin() then raise exception 'Administrator required'; end if;
  insert into pharmacy_businesses(name) values (business_name) returning id into made;
  update member_pharmacies set business_id = made where id = any(branch_ids);
  return made;
end; $$;

-- Zonal dues and other levies: yearly, monthly or one-off.
alter table public.member_dues_levies
  ADD COLUMN IF NOT EXISTS frequency text not null default 'yearly' check (frequency in ('yearly','monthly','once'));

-- Paystack subaccounts. owner is 'national', 'lagos', 'building' or 'zone:<name>'.
CREATE TABLE IF NOT EXISTS public.payment_accounts (
  owner text primary key,
  business_name text not null,
  account_name text not null,
  account_last4 text not null,
  subaccount_code text not null,
  status text not null default 'pending' check (status in ('pending','approved')),
  created_by uuid references auth.users(id),
  approved_by uuid references auth.users(id)
);
alter table public.payment_accounts enable row level security;
revoke all on public.payment_accounts from anon, authenticated;
grant select on public.payment_accounts to authenticated;
DROP POLICY IF EXISTS "Admins view accounts" ON public.payment_accounts;
create policy "Admins view accounts" on public.payment_accounts for select to authenticated using (public.is_admin());

CREATE OR REPLACE FUNCTION public.approve_payment_account(target text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required'; end if;
  update payment_accounts set status='approved', approved_by=auth.uid() where owner=target;
end; $$;

-- Current holder renews for the following year; admin still approves.
CREATE OR REPLACE FUNCTION public.renew_superintendent(target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare item superintendent_appointments;
begin
  select * into item from superintendent_appointments where id=target and user_id=auth.uid() and status='approved';
  if not found then raise exception 'Only the current holder can renew'; end if;
  perform request_superintendent(item.pharmacy_id, item.year + 1, 'Renewal');
end; $$;

revoke all on function public.admin_link_branches(uuid[],text), public.approve_payment_account(text), public.renew_superintendent(uuid) from public, anon;
grant execute on function public.admin_link_branches(uuid[],text), public.approve_payment_account(text), public.renew_superintendent(uuid) to authenticated;
