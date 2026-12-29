-- Member experiences are stored with member feedback, separately from
-- exhibitor and sponsor responses. Earlier submissions remain unchanged.
alter table public.preconference_responses
  add column if not exists experience_feedback jsonb not null default '{}'::jsonb;

ALTER TABLE public.preconference_responses DROP CONSTRAINT IF EXISTS preconference_experience_feedback_shape;
ALTER TABLE public.preconference_responses DROP CONSTRAINT IF EXISTS preconference_experience_feedback_shape;
alter table public.preconference_responses
  add constraint preconference_experience_feedback_shape
  check (jsonb_typeof(experience_feedback) = 'object' and octet_length(experience_feedback::text) <= 30000);

grant insert (experience_feedback) on public.preconference_responses to anon;

create or replace function public.preconference_area_summary()
returns jsonb language sql stable security invoker set search_path = public
as $$
  with ratings as (
    select area.key as area,
      case when area.value->>'rating' ~ '^[1-5]$' then (area.value->>'rating')::integer end as rating
    from public.preconference_responses r
    cross join lateral jsonb_each(r.experience_feedback) area
    where jsonb_typeof(area.value) = 'object'
  ), totals as (
    select area, count(rating) as rated,
      count(*) filter (where rating <= 2) as poor_or_fair,
      round(avg(rating), 1) as average_rating
    from ratings group by area having count(rating) > 0
  )
  select coalesce(jsonb_agg(to_jsonb(totals) order by area), '[]'::jsonb) from totals;
$$;
revoke all on function public.preconference_area_summary() from public;
grant execute on function public.preconference_area_summary() to authenticated;
