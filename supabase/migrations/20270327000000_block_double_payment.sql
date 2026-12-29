-- Refuse a new dues payment for a premises the ACPN list already shows as fully paid.
create or replace function public.block_recorded_dues_payment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from public.member_roster_levies l
    join public.member_registry_2026 r on r.pcn_number = l.pcn_number
    where r.claimed_user_id = new.user_id and l.membership_year = new.membership_year
      and l.state_paid and l.building_levy_paid and l.national_paid
      and lower(regexp_replace(l.premise_name,'[^a-zA-Z0-9]','','g'))
        = lower(regexp_replace(coalesce(new.pharmacy_name,''),'[^a-zA-Z0-9]','','g'))
  ) then
    raise exception 'These dues are already recorded as paid for this pharmacy and year';
  end if;
  return new;
end; $$;
drop trigger if exists block_recorded_dues_payment on public.member_dues_payments;
DROP TRIGGER IF EXISTS block_recorded_dues_payment ON public.member_dues_payments;
create trigger block_recorded_dues_payment before insert on public.member_dues_payments
  for each row execute function public.block_recorded_dues_payment();
