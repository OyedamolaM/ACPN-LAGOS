-- Levies already paid according to the uploaded ACPN list (one row per pharmacist and premises).
CREATE TABLE IF NOT EXISTS public.member_roster_levies (
  record_key text not null,
  membership_year smallint not null check (membership_year between 2026 and 2100),
  pcn_number text not null default '',
  full_name text not null,
  premise_name text not null default '',
  state_paid boolean not null default false,
  building_levy_paid boolean not null default false,
  national_paid boolean not null default false,
  imported_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (record_key, membership_year)
);
alter table public.member_roster_levies enable row level security;
revoke all on public.member_roster_levies from public, anon, authenticated;
grant select on public.member_roster_levies to authenticated;
DROP POLICY IF EXISTS "Admins view roster levies" ON public.member_roster_levies;
create policy "Admins view roster levies" on public.member_roster_levies
  for select to authenticated using (public.is_admin());

CREATE OR REPLACE FUNCTION public.admin_import_roster_levies(import_rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare saved integer;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  insert into public.member_roster_levies as t
    (record_key,membership_year,pcn_number,full_name,premise_name,state_paid,building_levy_paid,national_paid,imported_by)
  select distinct on (k, y) k, y, pcn, name, premise, s, b, n, auth.uid()
  from (
    select lower(regexp_replace(coalesce(nullif(x.pcn_number,''), x.full_name),'[^a-zA-Z0-9]','','g') || '|' ||
             regexp_replace(coalesce(x.premise_name,''),'[^a-zA-Z0-9]','','g')) as k,
      x.membership_year as y, coalesce(x.pcn_number,'') as pcn, x.full_name as name,
      coalesce(x.premise_name,'') as premise, coalesce(x.state_paid,false) as s,
      coalesce(x.building_levy_paid,false) as b, coalesce(x.national_paid,false) as n
    from jsonb_to_recordset(import_rows) as x(pcn_number text, full_name text, premise_name text,
      membership_year smallint, state_paid boolean, building_levy_paid boolean, national_paid boolean)
    where coalesce(x.full_name,'') <> ''
  ) r
  order by k, y
  on conflict (record_key,membership_year) do update set
    state_paid = t.state_paid or excluded.state_paid,
    building_levy_paid = t.building_levy_paid or excluded.building_levy_paid,
    national_paid = t.national_paid or excluded.national_paid,
    updated_at = now();
  get diagnostics saved = row_count;
  return saved;
end; $$;
revoke all on function public.admin_import_roster_levies(jsonb) from public, anon;
grant execute on function public.admin_import_roster_levies(jsonb) to authenticated;

-- A member sees only rows for the roster record they have claimed.
CREATE OR REPLACE FUNCTION public.my_roster_levies()
returns setof public.member_roster_levies language sql stable security definer set search_path = public as $$
  select l.* from public.member_roster_levies l
  join public.member_registry_2026 r on r.pcn_number = l.pcn_number
  where r.claimed_user_id = auth.uid();
$$;
revoke all on function public.my_roster_levies() from public, anon;
grant execute on function public.my_roster_levies() to authenticated;
