-- Admin-only, database-aggregated membership and dues snapshot.
create or replace function public.admin_member_statistics()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb; local_today date; local_month date; local_year integer;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  local_today := (now() at time zone 'Africa/Lagos')::date;
  local_month := date_trunc('month', now() at time zone 'Africa/Lagos')::date;
  local_year := extract(year from local_today)::integer;
  with profile_counts as (
    select count(*) total,
      count(*) filter(where profile_status='active') active,
      count(*) filter(where profile_status='suspended') suspended,
      count(*) filter(where profile_status='active' and not exists(select 1 from public.member_dues_payments d where d.user_id=p.user_id and d.membership_year=local_year and d.status='paid')) owing,
      count(*) filter(where (created_at at time zone 'Africa/Lagos')::date>=local_month) new_this_month
    from public.member_profiles p
  ), dues as (
    select
      coalesce(sum(d.total_amount_kobo) filter(where d.status='paid' and (d.paid_at at time zone 'Africa/Lagos')::date>=local_month),0) collected_month,
      coalesce(sum(d.total_amount_kobo) filter(where d.status='paid' and d.membership_year=local_year),0) collected_year
    from public.member_dues_payments d
  ), outstanding as (
    select coalesce(sum(r.national_amount_kobo+r.state_amount_kobo+r.zonal_amount_kobo+
      case when local_today>r.due_date then round((r.national_amount_kobo+r.state_amount_kobo+r.zonal_amount_kobo)*0.5)::integer else 0 end),0) amount
    from public.member_profiles p join public.member_dues_rate_cards r on lower(r.zone)=lower(p.zone) and r.membership_year=local_year and r.active and r.zonal_configured
    where p.profile_status='active' and not exists(select 1 from public.member_dues_payments d where d.user_id=p.user_id and d.membership_year=local_year and d.status='paid')
  ), latest_event as (
    select e.id,e.title,e.starts_at,count(a.id)::integer attendees
    from public.member_events e left join public.member_event_attendance a on a.event_id=e.id
    where e.status in ('completed','published') and e.event_type='meeting' and e.starts_at<=now()
    group by e.id,e.title,e.starts_at order by e.starts_at desc limit 1
  )
  select jsonb_build_object(
    'as_of',now(),
    'membership',jsonb_build_object('total',c.total,'active',c.active,'owing',c.owing,'suspended',c.suspended,'new_this_month',c.new_this_month),
    'dues',jsonb_build_object('collected_month_kobo',d.collected_month,'collected_year_kobo',d.collected_year,'outstanding_kobo',o.amount,'year',local_year),
    'by_zone',coalesce((select jsonb_agg(to_jsonb(x) order by x.zone) from (select coalesce(nullif(trim(zone),''),'Not set') zone,count(*) total,count(*) filter(where profile_status='active') active from public.member_profiles group by 1) x),'[]'::jsonb),
    'by_lga',coalesce((select jsonb_agg(to_jsonb(x) order by x.lga) from (select coalesce(nullif(trim(lga),''),'Not set') lga,count(*) total from public.member_profiles group by 1) x),'[]'::jsonb),
    'by_lcda',coalesce((select jsonb_agg(to_jsonb(x) order by x.lcda) from (select coalesce(nullif(trim(lcda),''),'Not set') lcda,count(*) total from public.member_profiles group by 1) x),'[]'::jsonb),
    'by_practice_type',coalesce((select jsonb_agg(to_jsonb(x) order by x.practice_type) from (select coalesce(nullif(trim(practice_type),''),'Not set') practice_type,count(*) total from public.member_profiles group by 1) x),'[]'::jsonb),
    'by_programme',coalesce((select jsonb_agg(to_jsonb(x) order by x.category,x.scheme_name) from (select a.category,a.scheme_name,count(distinct a.user_id) members from public.member_programme_affiliations a where a.registered and a.status='active' group by a.category,a.scheme_name) x),'[]'::jsonb),
    'last_meeting',(select jsonb_build_object('id',id,'title',title,'starts_at',starts_at,'attendees',attendees) from latest_event)
  ) into result from profile_counts c cross join dues d cross join outstanding o;
  return result;
end $$;
revoke all on function public.admin_member_statistics() from public,anon;
grant execute on function public.admin_member_statistics() to authenticated;
