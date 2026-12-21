-- Return only the signed-in suspended member's current-year branch dues summary.
-- This is informational; it never changes member status or applies suspension.
create or replace function public.member_suspension_dues_summary()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb; local_year integer; local_today date;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if not exists(select 1 from public.member_profiles where user_id=auth.uid() and profile_status='suspended') then
    raise exception 'This summary is available to suspended members only' using errcode='42501';
  end if;
  local_today:=(now() at time zone 'Africa/Lagos')::date;
  local_year:=extract(year from local_today)::integer;
  with branch_rates as (
    select b.id,b.premise_name,b.zone,b.practice_type,r.membership_year,r.due_date,r.membership_expires_on,
      r.national_amount_kobo,r.state_amount_kobo,r.zonal_amount_kobo,
      coalesce((select sum(l.amount_kobo) from public.member_dues_levies l
        where l.membership_year=r.membership_year and l.active and b.practice_type=any(l.practice_types)
          and (l.scope='state' or (l.scope='zonal' and lower(l.zone)=lower(trim(b.zone))))),0) all_levies,
      coalesce((select sum(l.amount_kobo) from public.member_dues_levies l
        where l.membership_year=r.membership_year and l.active and l.scope='state' and lower(l.name)='building levy'
          and b.practice_type=any(l.practice_types)),0) building_levy
    from public.member_pharmacies b join public.member_dues_rate_cards r
      on r.membership_year=local_year and r.active and r.zonal_configured and lower(r.zone)=lower(trim(b.zone))
    where b.owner_user_id=auth.uid() and b.status in ('active','pending_review')
  ), branch_amounts as (
    select x.*,
      greatest(0,x.all_levies-x.building_levy) extra_levies,
      case when local_today>x.due_date then round(x.state_amount_kobo*0.5)::integer else 0 end penalty,
      exists(select 1 from public.member_dues_payments d where d.pharmacy_id=x.id and d.membership_year=x.membership_year and d.status='paid') paid,
      coalesce((select d.status from public.member_dues_payments d where d.pharmacy_id=x.id and d.membership_year=x.membership_year
        and d.status in ('pending','manual_pending') order by d.created_at desc limit 1),'') open_payment,
      (select d.total_amount_kobo from public.member_dues_payments d where d.pharmacy_id=x.id and d.membership_year=x.membership_year
        and d.status in ('pending','manual_pending') order by d.created_at desc limit 1) open_payment_amount,
      exists(select 1 from public.member_dues_payments d where d.user_id=auth.uid() and d.pharmacy_id is null
        and d.membership_year=x.membership_year and d.status in ('pending','manual_pending','paid')) legacy_unassigned
    from branch_rates x
  ), outstanding as (
    select *,coalesce(open_payment_amount,national_amount_kobo+state_amount_kobo+zonal_amount_kobo+building_levy+extra_levies+penalty) due_amount_kobo
    from branch_amounts where not paid and not legacy_unassigned
  )
  select jsonb_build_object(
    'membership_year',local_year,
    'due_date',make_date(local_year,12,31),
    'configured_branch_count',(select count(*) from branch_rates),
    'as_of',local_today,
    'items',coalesce((select jsonb_agg(jsonb_build_object(
      'pharmacy_name',premise_name,'zone',zone,'due_amount_kobo',due_amount_kobo,
      'state_dues_kobo',state_amount_kobo,'penalty_kobo',penalty,'payment_status',open_payment,
      'due_date',due_date,'membership_expires_on',membership_expires_on
    ) order by premise_name) from outstanding),'[]'::jsonb),
    'total_due_kobo',coalesce((select sum(due_amount_kobo) from outstanding),0),
    'legacy_payment_needs_reconciliation',exists(select 1 from branch_amounts where legacy_unassigned),
    'current_year_paid_branch_count',(select count(*) from branch_amounts where paid)
  ) into result;
  return result;
end $$;
revoke all on function public.member_suspension_dues_summary() from public,anon;
grant execute on function public.member_suspension_dues_summary() to authenticated;

