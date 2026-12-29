-- Monthly charges are for zonal levies only; state levies stay yearly or one-off.
ALTER TABLE public.member_dues_levies DROP CONSTRAINT IF EXISTS monthly_levies_are_zonal;
ALTER TABLE public.member_dues_levies DROP CONSTRAINT IF EXISTS monthly_levies_are_zonal;
alter table public.member_dues_levies
  add constraint monthly_levies_are_zonal check (frequency <> 'monthly' or coalesce(zone,'') <> '');
