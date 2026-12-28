alter table public.member_registry_2026
  drop constraint if exists member_registry_2026_pcn_number_check,
  drop constraint if exists member_registry_2026_full_name_check,
  drop constraint if exists member_registry_2026_email_check,
  drop constraint if exists member_registry_2026_phone_check,
  drop constraint if exists member_registry_2026_zone_check,
  drop constraint if exists member_registry_2026_premise_name_check;
-- Claiming a record copies these into the profile, so they must accept the same values.
alter table public.member_profiles
  drop constraint if exists member_profiles_pcn_number_check,
  drop constraint if exists member_profiles_whatsapp_phone_check,
  drop constraint if exists member_profiles_zone_check,
  drop constraint if exists member_profiles_premise_name_check;

create or replace function public.import_member_registry_2026(import_rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare imported integer;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  insert into public.member_registry_2026 as t (pcn_number,full_name,email,phone,zone,premise_name)
  select distinct on (x.pcn_number) x.pcn_number, x.full_name, coalesce(x.email,''),
    regexp_replace(coalesce(x.phone,''), '[^0-9]', '', 'g'), coalesce(x.zone,''), coalesce(x.premise_name,'')
  from jsonb_to_recordset(import_rows) as x(pcn_number text, full_name text, email text, phone text, zone text, premise_name text)
  order by x.pcn_number
  on conflict (pcn_number) do update set full_name = excluded.full_name,
    email = coalesce(nullif(excluded.email,''), t.email), phone = coalesce(nullif(excluded.phone,''), t.phone),
    zone = coalesce(nullif(excluded.zone,''), t.zone), premise_name = coalesce(nullif(excluded.premise_name,''), t.premise_name),
    updated_at = now();
  get diagnostics imported = row_count;
  return imported;
end; $$;
