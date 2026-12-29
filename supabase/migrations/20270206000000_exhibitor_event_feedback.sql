-- Partner event feedback remains separate from member responses.
-- Preserve earlier submissions that did not collect member details.
alter table public.during_conference_responses
  ADD COLUMN IF NOT EXISTS full_name text, ADD COLUMN IF NOT EXISTS email text, ADD COLUMN IF NOT EXISTS phone text, ADD COLUMN IF NOT EXISTS premise text, ADD COLUMN IF NOT EXISTS zone text;
alter table public.post_conference_responses
  ADD COLUMN IF NOT EXISTS full_name text, ADD COLUMN IF NOT EXISTS email text, ADD COLUMN IF NOT EXISTS phone text, ADD COLUMN IF NOT EXISTS premise text, ADD COLUMN IF NOT EXISTS zone text;

CREATE OR REPLACE FUNCTION public.valid_event_member_details(full_name text, email text, phone text, premise text, zone text)
returns boolean language sql immutable set search_path = public
as $$ select
  full_name is not null and length(trim(full_name)) between 1 and 150 and
  email is not null and length(trim(email)) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and
  phone is not null and length(trim(phone)) between 7 and 30 and phone ~ '^[+0-9 ().-]+$' and length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 7 and
  premise is not null and length(trim(premise)) between 1 and 200 and zone is not null and length(trim(zone)) between 1 and 120
$$;
ALTER TABLE public.during_conference_responses DROP CONSTRAINT IF EXISTS during_member_details_required;
ALTER TABLE public.during_conference_responses DROP CONSTRAINT IF EXISTS during_member_details_required;
alter table public.during_conference_responses add constraint during_member_details_required check (public.valid_event_member_details(full_name,email,phone,premise,zone)) not valid;
ALTER TABLE public.post_conference_responses DROP CONSTRAINT IF EXISTS post_member_details_required;
ALTER TABLE public.post_conference_responses DROP CONSTRAINT IF EXISTS post_member_details_required;
alter table public.post_conference_responses add constraint post_member_details_required check (public.valid_event_member_details(full_name,email,phone,premise,zone)) not valid;
grant insert (full_name,email,phone,premise,zone) on public.during_conference_responses to anon;
grant insert (full_name,email,phone,premise,zone) on public.post_conference_responses to anon;

CREATE TABLE IF NOT EXISTS public.exhibitor_event_responses (
  id uuid primary key default gen_random_uuid(),
  submitted_at timestamptz not null default now(),
  stage text not null check (stage in ('during', 'post')),
  organization text not null check (char_length(trim(organization)) between 1 and 200),
  contact_name text not null check (char_length(trim(contact_name)) between 1 and 150),
  email text not null check (char_length(trim(email)) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  phone text not null check (char_length(trim(phone)) between 7 and 30 and phone ~ '^[+0-9 ().-]+$' and length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 7),
  overall_rating smallint not null check (overall_rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 3000),
  suggestion text not null default '' check (char_length(suggestion) <= 3000)
);

alter table public.exhibitor_event_responses enable row level security;
revoke all on public.exhibitor_event_responses from anon, authenticated;
grant insert (stage, organization, contact_name, email, phone, overall_rating, comment, suggestion) on public.exhibitor_event_responses to anon;
grant select on public.exhibitor_event_responses to authenticated;
DROP POLICY IF EXISTS "Exhibitors can submit event feedback during its survey window" ON public.exhibitor_event_responses;
create policy "Exhibitors can submit event feedback during its survey window"
  on public.exhibitor_event_responses for insert to anon
  with check (
    (stage = 'during' and now() >= '2027-03-16 00:00:00+01'::timestamptz and now() < '2027-03-19 00:00:00+01'::timestamptz)
    or (stage = 'post' and now() >= '2027-03-19 00:00:00+01'::timestamptz)
  );
DROP POLICY IF EXISTS "Partner analysts can review exhibitor event feedback" ON public.exhibitor_event_responses;
create policy "Partner analysts can review exhibitor event feedback"
  on public.exhibitor_event_responses for select to authenticated using (public.is_partner_admin());

-- These checks also apply to requests made directly to the database API.
drop policy if exists "Public can submit during feedback" on public.during_conference_responses;
DROP POLICY IF EXISTS "Public can submit during feedback" ON public.during_conference_responses;
create policy "Public can submit during feedback" on public.during_conference_responses for insert to anon
  with check (now() >= '2027-03-16 00:00:00+01'::timestamptz and now() < '2027-03-19 00:00:00+01'::timestamptz);
drop policy if exists "Public can submit post feedback" on public.post_conference_responses;
DROP POLICY IF EXISTS "Public can submit post feedback" ON public.post_conference_responses;
create policy "Public can submit post feedback" on public.post_conference_responses for insert to anon
  with check (now() >= '2027-03-19 00:00:00+01'::timestamptz);
