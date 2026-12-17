-- Aggregate in PostgreSQL so reporting is not truncated by the API row limit.
create or replace function public.preconference_insights()
returns jsonb language sql stable security invoker set search_path = public
as $$
  with sentiment_counts as (
    select sentiment, count(*) as n from public.feedback_analyses group by sentiment
  ), issue_rows as (
    select lower(trim(label)) as theme, a.response_id, a.severity, a.impact,
      a.summary
    from public.feedback_analyses a
    cross join lateral unnest(case when cardinality(a.themes) > 0 then a.themes else array[a.category] end) label
    where length(trim(label)) > 0
    group by lower(trim(label)), a.response_id, a.severity, a.impact, a.summary
  ), issues as (
    select theme, count(*) as frequency, round(avg(severity),1) as average_severity,
      round(avg(impact),1) as average_impact,
      round(count(*) * avg(severity) * avg(impact),1) as priority_score,
      min(summary) as example_summary
    from issue_rows group by theme order by priority_score desc limit 5
  )
  select jsonb_build_object(
    'sentiment', jsonb_build_object(
      'positive', coalesce((select n from sentiment_counts where sentiment = 'positive'),0),
      'negative', coalesce((select n from sentiment_counts where sentiment = 'negative'),0),
      'neutral', coalesce((select n from sentiment_counts where sentiment = 'neutral'),0),
      'mixed', coalesce((select n from sentiment_counts where sentiment = 'mixed'),0)),
    'issues', coalesce((select jsonb_agg(to_jsonb(issues) order by priority_score desc) from issues), '[]'::jsonb)
  );
$$;
revoke all on function public.preconference_insights() from public;
grant execute on function public.preconference_insights() to authenticated;

create or replace function public.pending_preconference_ids(batch_size integer default 40)
returns table(id uuid) language sql stable security invoker set search_path = public
as $$
  select r.id from public.preconference_responses r
  where not exists (select 1 from public.feedback_analyses a where a.response_id = r.id)
  order by r.submitted_at, r.id limit greatest(1, least(batch_size, 40));
$$;
revoke all on function public.pending_preconference_ids(integer) from public;
grant execute on function public.pending_preconference_ids(integer) to authenticated;
