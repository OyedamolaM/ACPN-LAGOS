CREATE TABLE IF NOT EXISTS public.superintendent_appointments (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.member_pharmacies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  year smallint not null check (year between 2026 and 2100),
  status text not null default 'pending' check (status in ('pending','approved','released','rejected')),
  note text not null default '' check (char_length(note) <= 500),
  decided_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
CREATE unique INDEX IF NOT EXISTS superintendent_one_holder on public.superintendent_appointments(pharmacy_id,year) where status='approved';
CREATE unique INDEX IF NOT EXISTS superintendent_one_request on public.superintendent_appointments(pharmacy_id,year,user_id) where status in ('pending','approved');
alter table public.superintendent_appointments enable row level security;
revoke all on public.superintendent_appointments from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.search_superintendent_pharmacies(term text, for_year int)
returns table(pharmacy_id uuid, premise_name text, premise_address text, zone text, taken boolean)
language sql stable security definer set search_path=public as $$
  select p.id, p.premise_name::text, p.premise_address::text, p.zone::text,
    exists(select 1 from superintendent_appointments a where a.pharmacy_id=p.id and a.year=for_year and a.status='approved')
  from member_pharmacies p
  where p.status='approved' and length(trim(term))>=3 and strpos(lower(p.premise_name), lower(trim(term)))>0
    and exists(select 1 from member_profiles m where m.user_id=auth.uid() and m.profile_status='active')
  order by p.premise_name limit 20;
$$;

CREATE OR REPLACE FUNCTION public.request_superintendent(target uuid, for_year int, request_note text default '')
returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from member_profiles where user_id=auth.uid() and profile_status='active') then raise exception 'Active membership required'; end if;
  if for_year not between extract(year from now())::int and extract(year from now())::int+1 then raise exception 'Choose this year or next year'; end if;
  if not exists(select 1 from member_pharmacies where id=target and status='approved') then raise exception 'Pharmacy not available'; end if;
  if exists(select 1 from superintendent_appointments where pharmacy_id=target and year=for_year and user_id=auth.uid() and status in ('pending','approved')) then raise exception 'You already have a request for this pharmacy and year'; end if;
  insert into superintendent_appointments(pharmacy_id,user_id,year,note) values(target,auth.uid(),for_year,left(coalesce(request_note,''),500)) ON CONFLICT DO NOTHING;
end; $$;

-- Members see their own records; admins see everything.
CREATE OR REPLACE FUNCTION public.superintendent_list()
returns table(id uuid, premise_name text, year int, status text, member_name text, pcn text, note text, mine boolean, position_taken boolean, other_premises bigint)
language sql stable security definer set search_path=public as $$
  select a.id, p.premise_name::text, a.year::int, a.status, trim(m.first_name||' '||m.surname), m.pcn_number::text, a.note, a.user_id=auth.uid(),
    exists(select 1 from superintendent_appointments h where h.pharmacy_id=a.pharmacy_id and h.year=a.year and h.status='approved' and h.id<>a.id),
    (select count(*) from superintendent_appointments o where o.user_id=a.user_id and o.year=a.year and o.status='approved' and o.pharmacy_id<>a.pharmacy_id)
  from superintendent_appointments a join member_pharmacies p on p.id=a.pharmacy_id join member_profiles m on m.user_id=a.user_id
  where a.user_id=auth.uid() or is_admin()
  order by (a.status='pending') desc, a.updated_at desc limit 500;
$$;

CREATE OR REPLACE FUNCTION public.release_superintendent(target uuid)
returns void language sql security definer set search_path=public as $$
  update superintendent_appointments set status='released', updated_at=now(), decided_by=auth.uid()
  where id=target and user_id=auth.uid() and status in ('pending','approved');
$$;

CREATE OR REPLACE FUNCTION public.decide_superintendent(target uuid, approve boolean)
returns void language plpgsql security definer set search_path=public as $$
declare item superintendent_appointments;
begin
  if not is_admin() then raise exception 'Administrator required'; end if;
  select * into item from superintendent_appointments where id=target and status='pending' for update;
  if not found then raise exception 'Request is no longer pending'; end if;
  if approve then
    update superintendent_appointments set status='released', updated_at=now(), decided_by=auth.uid()
    where pharmacy_id=item.pharmacy_id and year=item.year and status='approved';
  end if;
  update superintendent_appointments set status=case when approve then 'approved' else 'rejected' end, updated_at=now(), decided_by=auth.uid() where id=target;
end; $$;

revoke all on function public.search_superintendent_pharmacies(text,int), public.request_superintendent(uuid,int,text), public.superintendent_list(), public.release_superintendent(uuid), public.decide_superintendent(uuid,boolean) from public, anon;
grant execute on function public.search_superintendent_pharmacies(text,int), public.request_superintendent(uuid,int,text), public.superintendent_list(), public.release_superintendent(uuid), public.decide_superintendent(uuid,boolean) to authenticated;
