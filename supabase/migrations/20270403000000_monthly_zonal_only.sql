-- Monthly charges are for zonal levies only; state levies stay yearly or one-off.
alter table public.member_dues_levies
  add constraint monthly_levies_are_zonal check (frequency <> 'monthly' or coalesce(zone,'') <> '');
