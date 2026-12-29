-- Preserve earlier responses, which did not collect identifying details.
alter table public.preconference_responses
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS premise text,
  ADD COLUMN IF NOT EXISTS zone text;

-- NOT VALID leaves existing anonymous responses intact while requiring these
-- fields on new inserts and updates.
ALTER TABLE public.preconference_responses DROP CONSTRAINT IF EXISTS preconference_member_details_required;
ALTER TABLE public.preconference_responses DROP CONSTRAINT IF EXISTS preconference_member_details_required;
alter table public.preconference_responses
  add constraint preconference_member_details_required check (
    full_name is not null and length(trim(full_name)) between 1 and 150 and
    email is not null and length(trim(email)) between 3 and 254 and
    email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and
    phone is not null and length(trim(phone)) between 7 and 30 and
    phone ~ '^[+0-9 ().-]+$' and length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 7 and
    premise is not null and length(trim(premise)) between 1 and 200 and
    zone is not null and length(trim(zone)) between 1 and 120
  ) not valid;

grant insert (full_name, email, phone, premise, zone)
  on public.preconference_responses to anon;
