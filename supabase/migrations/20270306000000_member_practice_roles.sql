-- Add member professional categories used by meeting eligibility.
do $$ declare constraint_name text;
begin
  for constraint_name in
    select c.conname from pg_constraint c
    where c.conrelid='public.member_profiles'::regclass and c.contype='c'
      and pg_get_constraintdef(c.oid) like '%practice_role%'
  loop
    execute format('alter table public.member_profiles drop constraint %I',constraint_name);
  end loop;
end $$;
ALTER TABLE public.member_profiles DROP CONSTRAINT IF EXISTS member_profiles_practice_role_allowed;
ALTER TABLE public.member_profiles DROP CONSTRAINT IF EXISTS member_profiles_practice_role_allowed;
alter table public.member_profiles add constraint member_profiles_practice_role_allowed
  check(practice_role in ('','superintendent','owner','full_time_pharmacist','pharmacist','intern','staff','corporate','other'));
