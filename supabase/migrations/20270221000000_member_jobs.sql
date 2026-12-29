CREATE TABLE IF NOT EXISTS public.member_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.member_profiles(user_id) on delete restrict,
  title text not null check(char_length(trim(title)) between 3 and 180),
  pharmacy_name text not null check(char_length(trim(pharmacy_name)) between 2 and 200),
  zone text not null check(char_length(trim(zone)) between 1 and 120),
  lga text not null check(char_length(trim(lga)) between 1 and 120),
  job_type text not null check(job_type in ('full_time','part_time','intern','locum')),
  salary_range text not null default '' check(char_length(salary_range)<=120),
  description text not null check(char_length(trim(description)) between 20 and 4000),
  how_to_apply text not null check(char_length(trim(how_to_apply)) between 5 and 1500),
  closing_date date not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected','expired')),
  review_note text not null default '' check(char_length(review_note)<=800),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS member_jobs_public on public.member_jobs(status,closing_date,zone,lga,job_type);
CREATE INDEX IF NOT EXISTS member_jobs_owner on public.member_jobs(owner_id,created_at desc);
alter table public.member_jobs enable row level security;
revoke all on public.member_jobs from public,anon,authenticated;
grant select on public.member_jobs to authenticated;
grant insert(owner_id,title,pharmacy_name,zone,lga,job_type,salary_range,description,how_to_apply,closing_date) on public.member_jobs to authenticated;
DROP POLICY IF EXISTS "Members read active approved jobs and admins read all" ON public.member_jobs;
create policy "Members read active approved jobs and admins read all" on public.member_jobs
  for select to authenticated using((status='approved' and closing_date>=(now() at time zone 'Africa/Lagos')::date) or owner_id=auth.uid() or public.is_admin());
DROP POLICY IF EXISTS "Active members submit jobs for review" ON public.member_jobs;
create policy "Active members submit jobs for review" on public.member_jobs
  for insert to authenticated with check(owner_id=auth.uid() and status='pending' and closing_date>=(now() at time zone 'Africa/Lagos')::date and exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active'));
grant all on public.member_jobs to service_role;
create or replace function public.admin_review_member_job(target uuid,approved boolean,note text default '')
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if char_length(coalesce(note,''))>800 then raise exception 'Review note is too long'; end if;
  update public.member_jobs set status=case when approved then 'approved' else 'rejected' end,review_note=trim(coalesce(note,'')),reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=target and status='pending';
  if not found then raise exception 'Job is not awaiting review'; end if;
end $$;
revoke all on function public.admin_review_member_job(uuid,boolean,text) from public,anon;
grant execute on function public.admin_review_member_job(uuid,boolean,text) to authenticated;
