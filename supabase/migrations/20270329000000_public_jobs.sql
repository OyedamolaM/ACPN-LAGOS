-- Approved, open job posts are public. Only the fields below are exposed.
create or replace function public.public_jobs()
returns table(id uuid, title text, pharmacy_name text, zone text, lga text, job_type text, salary_range text, description text, how_to_apply text, closing_date date)
language sql stable security definer set search_path = public as $$
  select j.id, j.title, j.pharmacy_name, j.zone, j.lga, j.job_type, j.salary_range, j.description, j.how_to_apply, j.closing_date
  from public.member_jobs j
  where j.status = 'approved' and j.closing_date >= (now() at time zone 'Africa/Lagos')::date
  order by j.created_at desc limit 200;
$$;
revoke all on function public.public_jobs() from public;
grant execute on function public.public_jobs() to anon, authenticated;
