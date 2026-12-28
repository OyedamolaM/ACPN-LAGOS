-- Additive: nothing is linked until a member confirms a branch.
alter table public.member_roster_levies add column if not exists pharmacy_id uuid references public.member_pharmacies(id) on delete set null;

create or replace function public.my_imported_branches()
returns table(premise_name text, zone text)
language sql stable security definer set search_path=public as $$
  select distinct trim(n), r.zone::text
  from member_registry_2026 r, unnest(string_to_array(r.premise_name, '; ')) n
  where r.claimed_user_id = auth.uid() and char_length(trim(n)) >= 2
    and not exists(select 1 from member_pharmacies p where p.owner_user_id = auth.uid() and lower(trim(p.premise_name)) = lower(trim(n)));
$$;

create or replace function public.confirm_imported_branch(
  branch_name text, branch_zone text, address text, area text, council text, licence text, kind text, lat float8, lng float8)
returns uuid language plpgsql security definer set search_path=public as $$
declare made uuid;
begin
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if not exists(select 1 from my_imported_branches() b where b.premise_name = branch_name) then
    raise exception 'This branch is not waiting for confirmation';
  end if;
  insert into member_pharmacies(owner_user_id, premise_name, premise_address, zone, lga, lcda, pharmacy_license_number, practice_type, latitude, longitude)
  values (auth.uid(), branch_name, address, branch_zone, area, coalesce(council,''), coalesce(licence,''), kind, lat, lng)
  returning id into made;
  update member_roster_levies l set pharmacy_id = made
  from member_registry_2026 r
  where r.claimed_user_id = auth.uid() and l.pcn_number = r.pcn_number and l.pharmacy_id is null
    and lower(regexp_replace(l.premise_name,'[^a-zA-Z0-9]','','g')) = lower(regexp_replace(branch_name,'[^a-zA-Z0-9]','','g'));
  return made;
end $$;

revoke all on function public.my_imported_branches(), public.confirm_imported_branch(text,text,text,text,text,text,text,float8,float8) from public, anon;
grant execute on function public.my_imported_branches(), public.confirm_imported_branch(text,text,text,text,text,text,text,float8,float8) to authenticated;
