-- Secretariat confirmation: this imported 2026 roster has paid State/membership,
-- National and Building dues. Zonal dues are not included in this confirmation.
-- Apply only to imported roster records, never newly added MANUAL records or 2027.
update public.member_roster_levies l
set state_paid=true,building_levy_paid=true,national_paid=true,updated_at=now()
where l.membership_year=2026 and exists(
  select 1 from public.member_registry_2026 r
  where r.pcn_number=l.pcn_number and r.pcn_number not like 'MANUAL-%'
);

insert into public.member_roster_levies as t
  (record_key,membership_year,pcn_number,full_name,premise_name,state_paid,building_levy_paid,national_paid)
select case when octet_length(k.key)<=1000 then k.key else 'IMPORT-LEVY-'||md5(r.pcn_number||'|'||p.name) end,
  2026,r.pcn_number,r.full_name,p.name,true,true,true
from public.member_registry_2026 r
cross join lateral (
  select distinct trim(value) name from regexp_split_to_table(coalesce(r.premise_name,''),';[[:space:]]*') value
) p
cross join lateral (
  select lower(regexp_replace(r.pcn_number,'[^a-zA-Z0-9]','','g')||'|'||regexp_replace(p.name,'[^a-zA-Z0-9]','','g')) key
) k
where r.pcn_number not like 'MANUAL-%'
  and not exists(select 1 from public.member_roster_levies l
    where l.pcn_number=r.pcn_number and l.membership_year=2026 and trim(l.premise_name)=p.name)
on conflict(record_key,membership_year) do update set
  state_paid=true,building_levy_paid=true,national_paid=true,updated_at=now();

-- The existing imported-payment trigger creates ledger entries for these flags.
-- No payment amount, payment date, zonal payment or gateway receipt is invented.
