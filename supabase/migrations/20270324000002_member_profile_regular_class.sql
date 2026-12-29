-- Extend the member-class choices without rewriting existing profiles.
-- LGA/LCDA already allow empty strings in the member profile schema.
alter table public.member_profiles
  drop constraint if exists member_profiles_member_class_check;
ALTER TABLE public.member_profiles DROP CONSTRAINT IF EXISTS member_profiles_member_class_check;
ALTER TABLE public.member_profiles DROP CONSTRAINT IF EXISTS member_profiles_member_class_check;
alter table public.member_profiles
  add constraint member_profiles_member_class_check
  check (member_class in ('','Regular','MAW','FPSN','DCPharm'));
