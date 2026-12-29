-- Pharmacy premises, Lagos coordinates, staff credentials and review history.
CREATE TABLE IF NOT EXISTS public.member_pharmacies (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.member_profiles(user_id) on delete restrict,
  premise_name text not null check (char_length(trim(premise_name)) between 2 and 200),
  premise_address text not null check (char_length(trim(premise_address)) between 5 and 300),
  zone text not null check (char_length(trim(zone)) between 1 and 120),
  lga text not null check (char_length(trim(lga)) between 1 and 120),
  lcda text not null default '' check (char_length(lcda)<=120),
  practice_type text not null check (practice_type in ('retail','wholesale','distribution')),
  office_phone text not null default '' check (char_length(office_phone)<=30),
  company_email text not null default '' check (char_length(company_email)<=254),
  pharmacy_license_number text not null default '' check (char_length(pharmacy_license_number)<=100),
  latitude double precision not null,
  longitude double precision not null,
  directory_visible boolean not null default false,
  status text not null default 'pending_review' check (status in ('pending_review','needs_changes','active','rejected','suspended')),
  review_note text not null default '' check (char_length(review_note)<=800),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (latitude between 6.15 and 6.85 and longitude between 2.55 and 4.10)
);
CREATE INDEX IF NOT EXISTS member_pharmacies_owner on public.member_pharmacies(owner_user_id,created_at desc);
CREATE INDEX IF NOT EXISTS member_pharmacies_directory on public.member_pharmacies(status,zone,lga,practice_type);
CREATE INDEX IF NOT EXISTS member_pharmacies_geo on public.member_pharmacies(latitude,longitude) where status='active';
alter table public.member_pharmacies enable row level security;
revoke all on public.member_pharmacies from public,anon,authenticated;
grant select on public.member_pharmacies to authenticated;
grant insert(owner_user_id,premise_name,premise_address,zone,lga,lcda,practice_type,office_phone,company_email,pharmacy_license_number,latitude,longitude,directory_visible)
  on public.member_pharmacies to authenticated;
grant update(premise_name,premise_address,zone,lga,lcda,practice_type,office_phone,company_email,pharmacy_license_number,latitude,longitude,directory_visible)
  on public.member_pharmacies to authenticated;
DROP POLICY IF EXISTS "Owners and admins read pharmacy records; members read approved locations" ON public.member_pharmacies;
create policy "Owners and admins read pharmacy records; members read approved locations"
  on public.member_pharmacies for select to authenticated
  using (owner_user_id=auth.uid() or public.is_admin() or (status='active' and exists(
    select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active'
  )));
DROP POLICY IF EXISTS "Active members register a pharmacy" ON public.member_pharmacies;
create policy "Active members register a pharmacy"
  on public.member_pharmacies for insert to authenticated
  with check (owner_user_id=auth.uid() and exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active'));
DROP POLICY IF EXISTS "Owners update pharmacy details and admins manage records" ON public.member_pharmacies;
create policy "Owners update pharmacy details and admins manage records"
  on public.member_pharmacies for update to authenticated
  using (owner_user_id=auth.uid() or public.is_admin())
  with check (owner_user_id=auth.uid() or public.is_admin());
grant all on public.member_pharmacies to service_role;

CREATE TABLE IF NOT EXISTS public.pharmacy_review_events (
  id bigint generated always as identity primary key,
  pharmacy_id uuid not null references public.member_pharmacies(id) on delete restrict,
  actor_id uuid references auth.users(id),
  action text not null check(action in ('submitted','updated','approved','needs_changes','rejected','suspended','restored')),
  note text not null default '' check(char_length(note)<=800),
  created_at timestamptz not null default now()
);
alter table public.pharmacy_review_events enable row level security;
revoke all on public.pharmacy_review_events from public,anon,authenticated;
grant select on public.pharmacy_review_events to authenticated;
DROP POLICY IF EXISTS "Admins read pharmacy audit events" ON public.pharmacy_review_events;
create policy "Admins read pharmacy audit events" on public.pharmacy_review_events
  for select to authenticated using(public.is_admin());
grant all on public.pharmacy_review_events to service_role;

create or replace function public.log_pharmacy_submission()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.pharmacy_review_events(pharmacy_id,actor_id,action,note)
    values(new.id,new.owner_user_id,'submitted','Pharmacy submitted for ACPN Lagos review.') ON CONFLICT DO NOTHING;
  return new;
end $$;
revoke all on function public.log_pharmacy_submission() from public,anon,authenticated;
DROP TRIGGER IF EXISTS log_pharmacy_submission_after_insert ON public.member_pharmacies;
create trigger log_pharmacy_submission_after_insert after insert on public.member_pharmacies
  for each row execute function public.log_pharmacy_submission();

create or replace function public.reset_pharmacy_review_on_owner_edit()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid()=old.owner_user_id and (
    new.premise_name is distinct from old.premise_name or new.premise_address is distinct from old.premise_address or
    new.zone is distinct from old.zone or new.lga is distinct from old.lga or new.lcda is distinct from old.lcda or
    new.practice_type is distinct from old.practice_type or new.office_phone is distinct from old.office_phone or
    new.company_email is distinct from old.company_email or new.pharmacy_license_number is distinct from old.pharmacy_license_number or
    new.latitude is distinct from old.latitude or new.longitude is distinct from old.longitude or new.directory_visible is distinct from old.directory_visible
  ) then
    new.status:='pending_review'; new.review_note:='Owner updated pharmacy details; administrator review required.';
    new.submitted_at:=now(); new.reviewed_at:=null; new.reviewed_by:=null;
    insert into public.pharmacy_review_events(pharmacy_id,actor_id,action,note)
    values(old.id,auth.uid(),'updated','Owner changed pharmacy details; approval reset.');
  end if;
  new.updated_at:=now();
  return new;
end $$;
revoke all on function public.reset_pharmacy_review_on_owner_edit() from public,anon,authenticated;
DROP TRIGGER IF EXISTS reset_pharmacy_review_before_update ON public.member_pharmacies;
create trigger reset_pharmacy_review_before_update before update on public.member_pharmacies
  for each row execute function public.reset_pharmacy_review_on_owner_edit();

create or replace function public.review_member_pharmacy(target_id uuid, decision text, note text default '')
returns text language plpgsql security definer set search_path=public as $$
declare p public.member_pharmacies; action_name text;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if decision not in ('active','needs_changes','rejected','suspended','restored') then raise exception 'Invalid pharmacy review decision'; end if;
  if char_length(coalesce(note,''))>800 then raise exception 'Review note is too long'; end if;
  select * into p from public.member_pharmacies where id=target_id for update;
  if not found then raise exception 'Pharmacy record not found'; end if;
  if decision='restored' then decision:='active'; action_name:='restored';
  elsif decision='active' then action_name:='approved';
  else action_name:=decision; end if;
  update public.member_pharmacies set status=decision,review_note=trim(coalesce(note,'')),reviewed_by=auth.uid(),reviewed_at=now() where id=target_id;
  insert into public.pharmacy_review_events(pharmacy_id,actor_id,action,note)
    values(target_id,auth.uid(),action_name,trim(coalesce(note,''))) ON CONFLICT DO NOTHING;
  return decision;
end $$;
revoke all on function public.review_member_pharmacy(uuid,text,text) from public,anon;
grant execute on function public.review_member_pharmacy(uuid,text,text) to authenticated;

CREATE TABLE IF NOT EXISTS public.pharmacy_staff_credentials (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.member_pharmacies(id) on delete restrict,
  staff_name text not null check(char_length(trim(staff_name)) between 2 and 150),
  role_title text not null check(char_length(trim(role_title)) between 2 and 100),
  credential_type text not null check(credential_type in ('PCN pharmacist','technician','other')),
  credential_number text not null check(char_length(trim(credential_number)) between 1 and 80),
  status text not null default 'pending_review' check(status in ('pending_review','verified','rejected')),
  review_note text not null default '' check(char_length(review_note)<=800),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS pharmacy_staff_by_premise on public.pharmacy_staff_credentials(pharmacy_id,status);
alter table public.pharmacy_staff_credentials enable row level security;
revoke all on public.pharmacy_staff_credentials from public,anon,authenticated;
grant select on public.pharmacy_staff_credentials to authenticated;
grant insert(pharmacy_id,staff_name,role_title,credential_type,credential_number) on public.pharmacy_staff_credentials to authenticated;
grant update(staff_name,role_title,credential_type,credential_number) on public.pharmacy_staff_credentials to authenticated;
DROP POLICY IF EXISTS "Pharmacy owners and admins read staff credentials" ON public.pharmacy_staff_credentials;
create policy "Pharmacy owners and admins read staff credentials"
  on public.pharmacy_staff_credentials for select to authenticated
  using (public.is_admin() or exists(select 1 from public.member_pharmacies p where p.id=pharmacy_id and p.owner_user_id=auth.uid()));
DROP POLICY IF EXISTS "Owners add staff to their pharmacies" ON public.pharmacy_staff_credentials;
create policy "Owners add staff to their pharmacies"
  on public.pharmacy_staff_credentials for insert to authenticated
  with check (exists(select 1 from public.member_pharmacies p where p.id=pharmacy_id and p.owner_user_id=auth.uid() and p.status in ('active','pending_review','needs_changes')));
DROP POLICY IF EXISTS "Owners update staff credentials and admins manage all" ON public.pharmacy_staff_credentials;
create policy "Owners update staff credentials and admins manage all"
  on public.pharmacy_staff_credentials for update to authenticated
  using (public.is_admin() or exists(select 1 from public.member_pharmacies p where p.id=pharmacy_id and p.owner_user_id=auth.uid()))
  with check (public.is_admin() or exists(select 1 from public.member_pharmacies p where p.id=pharmacy_id and p.owner_user_id=auth.uid()));
grant all on public.pharmacy_staff_credentials to service_role;

create or replace function public.reset_staff_credential_review_on_owner_edit()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from public.member_pharmacies p where p.id=old.pharmacy_id and p.owner_user_id=auth.uid()) and (
    new.staff_name is distinct from old.staff_name or new.role_title is distinct from old.role_title or
    new.credential_type is distinct from old.credential_type or new.credential_number is distinct from old.credential_number
  ) then
    new.status:='pending_review';new.review_note:='Owner updated staff credentials; administrator review required.';new.reviewed_by:=null;new.reviewed_at:=null;
  end if;
  new.updated_at:=now();return new;
end $$;
revoke all on function public.reset_staff_credential_review_on_owner_edit() from public,anon,authenticated;
DROP TRIGGER IF EXISTS reset_staff_credential_review_before_update ON public.pharmacy_staff_credentials;
create trigger reset_staff_credential_review_before_update before update on public.pharmacy_staff_credentials
  for each row execute function public.reset_staff_credential_review_on_owner_edit();

create or replace function public.review_pharmacy_staff(target_id uuid, approved boolean, note text default '')
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if char_length(coalesce(note,''))>800 then raise exception 'Review note is too long'; end if;
  update public.pharmacy_staff_credentials set status=case when approved then 'verified' else 'rejected' end,
    review_note=trim(coalesce(note,'')),reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=target_id;
  if not found then raise exception 'Staff credential record not found'; end if;
end $$;
revoke all on function public.review_pharmacy_staff(uuid,boolean,text) from public,anon;
grant execute on function public.review_pharmacy_staff(uuid,boolean,text) to authenticated;

create or replace function public.search_nearby_pharmacies(center_lat double precision,center_lon double precision,radius_km double precision default 10)
returns table(id uuid,premise_name text,premise_address text,zone text,lga text,practice_type text,distance_km double precision)
language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or not exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active') then
    raise exception 'Active member required' using errcode='42501';
  end if;
  if center_lat is null or center_lon is null or radius_km is null or center_lat not between 6.15 and 6.85 or center_lon not between 2.55 and 4.10 or radius_km<=0 or radius_km>50 then
    raise exception 'Location or search radius is outside supported Lagos bounds';
  end if;
  return query
  select p.id,p.premise_name,p.premise_address,p.zone,p.lga,p.practice_type,
    (6371*2*asin(sqrt(least(1,power(sin(radians(p.latitude-center_lat)/2),2)+cos(radians(center_lat))*cos(radians(p.latitude))*power(sin(radians(p.longitude-center_lon)/2),2)))))::double precision
  from public.member_pharmacies p
  where p.status='active' and p.directory_visible and p.latitude is not null and p.longitude is not null
    and (6371*2*asin(sqrt(least(1,power(sin(radians(p.latitude-center_lat)/2),2)+cos(radians(center_lat))*cos(radians(p.latitude))*power(sin(radians(p.longitude-center_lon)/2),2)))))<=radius_km
  order by distance_km limit 100;
end $$;
revoke all on function public.search_nearby_pharmacies(double precision,double precision,double precision) from public,anon;
grant execute on function public.search_nearby_pharmacies(double precision,double precision,double precision) to authenticated;

create or replace function public.admin_pharmacy_report(status_filter text default '',zone_filter text default '',lga_filter text default '',page_size integer default 100,page_offset integer default 0)
returns table(id uuid,owner_user_id uuid,owner_name text,owner_email text,premise_name text,premise_address text,zone text,lga text,lcda text,practice_type text,company_email text,office_phone text,license_number text,latitude double precision,longitude double precision,status text,review_note text,submitted_at timestamptz)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  return query select f.id,f.owner_user_id,trim(concat_ws(' ',nullif(m.first_name,''),nullif(m.surname,''))),m.account_email,
    f.premise_name,f.premise_address,f.zone,f.lga,f.lcda,f.practice_type,f.company_email,f.office_phone,f.pharmacy_license_number,f.latitude,f.longitude,f.status,f.review_note,f.submitted_at
  from public.member_pharmacies f join public.member_profiles m on m.user_id=f.owner_user_id
  where (coalesce(status_filter,'')='' or f.status=status_filter)
    and (coalesce(zone_filter,'')='' or lower(f.zone)=lower(trim(zone_filter)))
    and (coalesce(lga_filter,'')='' or lower(f.lga)=lower(trim(lga_filter)))
  order by f.submitted_at desc,f.id
  limit greatest(1,least(coalesce(page_size,100),500)) offset greatest(coalesce(page_offset,0),0);
end $$;
revoke all on function public.admin_pharmacy_report(text,text,text,integer,integer) from public,anon;
grant execute on function public.admin_pharmacy_report(text,text,text,integer,integer) to authenticated;

create or replace function public.admin_pharmacy_staff_report(status_filter text default 'pending_review',page_size integer default 100,page_offset integer default 0)
returns table(id uuid,pharmacy_id uuid,premise_name text,owner_name text,staff_name text,role_title text,credential_type text,credential_number text,status text,review_note text,created_at timestamptz)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  return query select s.id,s.pharmacy_id,p.premise_name,
    trim(concat_ws(' ',nullif(m.first_name,''),nullif(m.surname,''))),s.staff_name,s.role_title,s.credential_type,s.credential_number,s.status,s.review_note,s.created_at
  from public.pharmacy_staff_credentials s join public.member_pharmacies p on p.id=s.pharmacy_id
    join public.member_profiles m on m.user_id=p.owner_user_id
  where coalesce(status_filter,'')='' or s.status=status_filter
  order by s.created_at desc,s.id limit greatest(1,least(coalesce(page_size,100),500)) offset greatest(coalesce(page_offset,0),0);
end $$;
revoke all on function public.admin_pharmacy_staff_report(text,integer,integer) from public,anon;
grant execute on function public.admin_pharmacy_staff_report(text,integer,integer) to authenticated;
