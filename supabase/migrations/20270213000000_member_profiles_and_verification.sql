-- Member account/profile foundation. Existing conference and partner responses stay separate.
CREATE TABLE IF NOT EXISTS public.member_registry_2026 (
  pcn_number text primary key check (char_length(pcn_number) between 1 and 40),
  full_name text not null check (char_length(full_name) between 1 and 250),
  email text not null default '' check (char_length(email) <= 254),
  phone text not null default '' check (char_length(phone) <= 30),
  zone text not null default '' check (char_length(zone) <= 120),
  premise_name text not null default '' check (char_length(premise_name) <= 200),
  dues_year smallint not null default 2026 check (dues_year = 2026),
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.member_registry_2026 enable row level security;
revoke all on public.member_registry_2026 from public, anon, authenticated;
grant select on public.member_registry_2026 to authenticated;
DROP POLICY IF EXISTS "Admins read the approved 2026 dues roster" ON public.member_registry_2026;
create policy "Admins read the approved 2026 dues roster"
  on public.member_registry_2026 for select to authenticated using (public.is_admin());
grant all on public.member_registry_2026 to service_role;

create or replace function public.import_member_registry_2026(import_rows jsonb)
returns integer language plpgsql security definer set search_path = public
as $$
declare imported integer;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  if jsonb_typeof(import_rows) is distinct from 'array' then
    raise exception 'Import 1 to 500 roster rows at a time';
  end if;
  if jsonb_array_length(import_rows) < 1 or jsonb_array_length(import_rows) > 500 then
    raise exception 'Import 1 to 500 roster rows at a time';
  end if;
  insert into public.member_registry_2026(pcn_number,full_name,email,phone,zone,premise_name)
  select regexp_replace(trim(x.pcn_number), '[[:space:]]', '', 'g'), trim(x.full_name),
    lower(trim(coalesce(x.email,''))), regexp_replace(trim(coalesce(x.phone,'')), '[^0-9]', '', 'g'),
    trim(coalesce(x.zone,'')), trim(coalesce(x.premise_name,''))
  from jsonb_to_recordset(import_rows) as x(pcn_number text, full_name text, email text, phone text, zone text, premise_name text)
  where length(trim(coalesce(x.pcn_number,''))) between 1 and 40
    and length(trim(coalesce(x.full_name,''))) between 1 and 250
    and length(trim(coalesce(x.email,''))) <= 254 and length(trim(coalesce(x.phone,''))) <= 30
    and length(trim(coalesce(x.zone,''))) <= 120 and length(trim(coalesce(x.premise_name,''))) <= 200
  on conflict (pcn_number) do update set full_name=excluded.full_name,email=excluded.email,
    phone=excluded.phone,zone=excluded.zone,premise_name=excluded.premise_name,updated_at=now();
  get diagnostics imported = row_count;
  return imported;
end;
$$;
revoke all on function public.import_member_registry_2026(jsonb) from public, anon;
grant execute on function public.import_member_registry_2026(jsonb) to authenticated;

CREATE TABLE IF NOT EXISTS public.member_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_email text not null default '' check (char_length(account_email) <= 254),
  first_name text not null default '' check (char_length(first_name) <= 100),
  middle_names text not null default '' check (char_length(middle_names) <= 150),
  surname text not null default '' check (char_length(surname) <= 100),
  member_class text not null default '' check (member_class in ('','MAW','FPSN','DCPharm')),
  gender text not null default '' check (gender in ('','female','male','other','prefer_not_to_say')),
  date_of_birth date,
  graduation_year smallint check (graduation_year is null or graduation_year between 1950 and 2100),
  graduation_school text not null default '' check (char_length(graduation_school) <= 200),
  pcn_number text not null default '' check (char_length(pcn_number) <= 40),
  whatsapp_phone text not null default '' check (char_length(whatsapp_phone) <= 30),
  premise_name text not null default '' check (char_length(premise_name) <= 200),
  premise_address text not null default '' check (char_length(premise_address) <= 300),
  office_phone text not null default '' check (char_length(office_phone) <= 30),
  company_email text not null default '' check (char_length(company_email) <= 254),
  zone text not null default '' check (char_length(zone) <= 120),
  lga text not null default '' check (char_length(lga) <= 120),
  lcda text not null default '' check (char_length(lcda) <= 120),
  practice_type text not null default '' check (practice_type in ('','retail','wholesale','distribution')),
  zone_position text not null default '' check (char_length(zone_position) <= 80),
  practice_role text not null default '' check (practice_role in ('','superintendent','owner','full_time_pharmacist','other')),
  has_emblem boolean,
  directory_visible boolean not null default false,
  profile_status text not null default 'incomplete' check (profile_status in ('incomplete','pending_review','needs_changes','active','rejected','suspended')),
  pcn_verification_status text not null default 'unverified' check (pcn_verification_status in ('unverified','matched','not_found','mismatch','manual_review')),
  review_message text not null default '' check (char_length(review_message) <= 800),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS member_profiles_review_queue on public.member_profiles(profile_status, submitted_at desc);
CREATE INDEX IF NOT EXISTS member_profiles_pcn_lookup on public.member_profiles(pcn_number) where pcn_number <> '';
alter table public.member_profiles enable row level security;
revoke all on public.member_profiles from public, anon, authenticated;
grant select on public.member_profiles to authenticated;
grant update (
  first_name, middle_names, surname, member_class, gender, date_of_birth,
  graduation_year, graduation_school, pcn_number, whatsapp_phone,
  premise_name, premise_address, office_phone, company_email, zone, lga, lcda,
  practice_type, zone_position, practice_role, has_emblem, directory_visible, updated_at
) on public.member_profiles to authenticated;
DROP POLICY IF EXISTS "Members read own profile and admins read applications" ON public.member_profiles;
create policy "Members read own profile and admins read applications"
  on public.member_profiles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
DROP POLICY IF EXISTS "Members update own profile details" ON public.member_profiles;
create policy "Members update own profile details"
  on public.member_profiles for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- New member accounts start with an empty profile. User metadata never grants a role.
create or replace function public.create_member_profile_for_auth_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.raw_user_meta_data ->> 'account_type' = 'member' then
    insert into public.member_profiles(user_id, account_email) values (new.id, lower(coalesce(new.email,''))) on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.create_member_profile_for_auth_user() from public, anon, authenticated;
drop trigger if exists create_member_profile_after_signup on auth.users;
DROP TRIGGER IF EXISTS create_member_profile_after_signup ON auth.users;
create trigger create_member_profile_after_signup after insert on auth.users
  for each row execute function public.create_member_profile_for_auth_user();

create or replace function public.sync_member_account_email()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  update public.member_profiles set account_email=lower(coalesce(new.email,'')), updated_at=now()
  where user_id=new.id;
  return new;
end;
$$;
revoke all on function public.sync_member_account_email() from public, anon, authenticated;
drop trigger if exists sync_member_profile_email on auth.users;
DROP TRIGGER IF EXISTS sync_member_profile_email ON auth.users;
create trigger sync_member_profile_email after update of email on auth.users
  for each row when (new.email is distinct from old.email)
  execute function public.sync_member_account_email();

create or replace function public.protect_active_member_pcn()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid()=old.user_id and old.profile_status='active' and new.pcn_number is distinct from old.pcn_number then
    raise exception 'Contact ACPN Lagos to update the PCN number on an active profile';
  end if;
  return new;
end;
$$;
revoke all on function public.protect_active_member_pcn() from public, anon, authenticated;
drop trigger if exists protect_active_member_pcn_update on public.member_profiles;
DROP TRIGGER IF EXISTS protect_active_member_pcn_update ON public.member_profiles;
create trigger protect_active_member_pcn_update before update on public.member_profiles
  for each row execute function public.protect_active_member_pcn();

CREATE TABLE IF NOT EXISTS public.member_profile_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.member_profiles(user_id) on delete cascade,
  reviewer_id uuid not null references auth.users(id),
  previous_status text not null,
  new_status text not null,
  pcn_verification_status text not null,
  note text not null default '' check (char_length(note) <= 800),
  created_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS member_profile_reviews_user on public.member_profile_reviews(user_id, created_at desc);
alter table public.member_profile_reviews enable row level security;
revoke all on public.member_profile_reviews from public, anon, authenticated;
grant select on public.member_profile_reviews to authenticated;
DROP POLICY IF EXISTS "Admins read profile review history" ON public.member_profile_reviews;
create policy "Admins read profile review history"
  on public.member_profile_reviews for select to authenticated using (public.is_admin());
grant all on public.member_profile_reviews to service_role;

create or replace function public.submit_my_member_profile()
returns text language plpgsql security definer set search_path = public
as $$
declare
  current_profile public.member_profiles;
  account_email text;
  roster_match boolean;
  roster_pcn_exists boolean;
  roster_email_missing boolean;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  select * into current_profile from public.member_profiles where user_id = auth.uid() for update;
  if not found then raise exception 'Member profile not found'; end if;
  if current_profile.profile_status not in ('incomplete','needs_changes') then
    raise exception 'This profile cannot be submitted in its current status';
  end if;
  if length(trim(current_profile.first_name)) = 0 or length(trim(current_profile.surname)) = 0 or
     length(trim(current_profile.pcn_number)) = 0 or length(trim(current_profile.whatsapp_phone)) = 0 or
     length(trim(current_profile.premise_name)) = 0 or length(trim(current_profile.zone)) = 0 then
    raise exception 'Complete your name, PCN number, WhatsApp number, premise and zone before submitting';
  end if;
  select lower(email) into account_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if account_email is null then raise exception 'Confirm your account email before submitting your profile'; end if;
  select exists(select 1 from public.member_registry_2026 r
    where regexp_replace(lower(r.pcn_number), '[^a-z0-9]', '', 'g') = regexp_replace(lower(trim(current_profile.pcn_number)), '[^a-z0-9]', '', 'g')
      and r.email = account_email),
    exists(select 1 from public.member_registry_2026 r
    where regexp_replace(lower(r.pcn_number), '[^a-z0-9]', '', 'g') = regexp_replace(lower(trim(current_profile.pcn_number)), '[^a-z0-9]', '', 'g')
    ),
    exists(select 1 from public.member_registry_2026 r
    where regexp_replace(lower(r.pcn_number), '[^a-z0-9]', '', 'g') = regexp_replace(lower(trim(current_profile.pcn_number)), '[^a-z0-9]', '', 'g') and r.email=''
    )
  into roster_match, roster_pcn_exists, roster_email_missing;
  update public.member_profiles set profile_status='pending_review',
    pcn_verification_status=case when roster_match then 'matched' when roster_pcn_exists and roster_email_missing then 'manual_review' when roster_pcn_exists then 'mismatch' else 'not_found' end,
    review_message='', submitted_at=now(), updated_at=now() where user_id=auth.uid();
  return 'pending_review';
end;
$$;
revoke all on function public.submit_my_member_profile() from public, anon;
grant execute on function public.submit_my_member_profile() to authenticated;

create or replace function public.review_member_profile(
  target_user uuid, decision text, note text default '', pcn_checked boolean default false
)
returns text language plpgsql security definer set search_path = public
as $$
declare current_profile public.member_profiles; verification text;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  if decision not in ('active','needs_changes','rejected','suspended') then raise exception 'Invalid review decision'; end if;
  if char_length(note) > 800 then raise exception 'Review note is too long'; end if;
  if decision='active' and not pcn_checked then raise exception 'Confirm the PCN was checked against the approved member source'; end if;
  select * into current_profile from public.member_profiles where user_id=target_user for update;
  if not found then raise exception 'Member profile not found'; end if;
  verification := case when decision='active' then 'matched' when decision='rejected' then 'mismatch' else current_profile.pcn_verification_status end;
  update public.member_profiles set profile_status=decision, pcn_verification_status=verification,
    review_message=trim(note), reviewed_at=now(), reviewed_by=auth.uid(), updated_at=now()
    where user_id=target_user;
  insert into public.member_profile_reviews(user_id,reviewer_id,previous_status,new_status,pcn_verification_status,note)
    values (target_user,auth.uid(),current_profile.profile_status,decision,verification,trim(note)) ON CONFLICT DO NOTHING;
  return decision;
end;
$$;
revoke all on function public.review_member_profile(uuid,text,text,boolean) from public, anon;
grant execute on function public.review_member_profile(uuid,text,text,boolean) to authenticated;


