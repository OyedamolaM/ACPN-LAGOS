-- Each registered pharmacy branch has a separate dues payment for each year.
-- Existing member-level records remain unassigned until ACPN reconciles them.
-- Applicants may register a branch before membership approval so they can pay dues.
drop policy if exists "Active members register a pharmacy" on public.member_pharmacies;
drop policy if exists "Members and applicants register their pharmacy" on public.member_pharmacies;
DROP POLICY IF EXISTS "Members and applicants register their pharmacy" ON public.member_pharmacies;
create policy "Members and applicants register their pharmacy"
  on public.member_pharmacies for insert to authenticated
  with check (owner_user_id=auth.uid() and exists(select 1 from public.member_profiles p
    where p.user_id=auth.uid() and p.profile_status in ('incomplete','pending_review','needs_changes','active')));

alter table public.member_dues_payments
  ADD COLUMN IF NOT EXISTS pharmacy_id uuid references public.member_pharmacies(id) on delete restrict,
  ADD COLUMN IF NOT EXISTS pharmacy_name text,
  ADD COLUMN IF NOT EXISTS pharmacy_address text;

drop index public.member_dues_payments_paid_year;
CREATE unique INDEX IF NOT EXISTS member_dues_payments_paid_branch_year
  on public.member_dues_payments(pharmacy_id, membership_year)
  where pharmacy_id is not null and status = 'paid';
CREATE unique INDEX IF NOT EXISTS member_dues_payments_open_branch_year
  on public.member_dues_payments(pharmacy_id, membership_year)
  where pharmacy_id is not null and status in ('pending', 'manual_pending');

-- Remove the old entry point so clients cannot create a new member-only charge.
drop function public.create_member_dues_payment(smallint, text);

CREATE OR REPLACE FUNCTION public.create_member_dues_payment(rate_year smallint, payment_kind text, target_pharmacy uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  branch public.member_pharmacies;
  r public.member_dues_rate_cards;
  current_email text;
  base_amount integer;
  penalty integer;
  new_id uuid;
  new_reference text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if payment_kind not in ('paystack','manual_transfer','pos') then raise exception 'Unsupported payment method'; end if;
  select * into branch from public.member_pharmacies where id=target_pharmacy and owner_user_id=auth.uid() for update;
  if not found then raise exception 'Choose a pharmacy branch registered to your account' using errcode='42501'; end if;
  if branch.status not in ('active','pending_review') then raise exception 'This pharmacy branch is not eligible for payment; contact ACPN Lagos'; end if;
  select lower(email) into current_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if current_email is null then raise exception 'Confirm your account email before paying dues'; end if;
  if exists(select 1 from public.member_dues_payments where user_id=auth.uid() and membership_year=rate_year
    and pharmacy_id is null and status in ('pending','manual_pending','paid')) then
    raise exception 'An earlier payment for this year is not linked to a branch. Contact ACPN Lagos to reconcile it before paying.';
  end if;
  select * into r from public.member_dues_rate_cards
    where membership_year=rate_year and lower(zone)=lower(trim(branch.zone)) and active;
  if not found then raise exception 'An approved dues rate is not configured for this branch zone and year'; end if;
  if not r.zonal_configured then raise exception 'Zonal dues have not been entered for this branch yet'; end if;
  base_amount := r.national_amount_kobo+r.state_amount_kobo+r.zonal_amount_kobo;
  if (now() at time zone 'Africa/Lagos')::date > r.due_date then penalty := round(base_amount*0.5)::integer; else penalty := 0; end if;
  if base_amount+penalty <= 0 then raise exception 'Dues rate must be greater than zero'; end if;
  if exists(select 1 from public.member_dues_payments where pharmacy_id=branch.id and membership_year=rate_year and status in ('pending','manual_pending','paid')) then
    raise exception 'A payment for this branch and year is already pending or paid. Check payment history.';
  end if;
  new_id := gen_random_uuid(); new_reference := 'ACPND-'||rate_year||'-'||replace(new_id::text,'-','');
  insert into public.member_dues_payments(id,user_id,pharmacy_id,pharmacy_name,pharmacy_address,membership_year,zone,payer_email,national_amount_kobo,state_amount_kobo,zonal_amount_kobo,penalty_amount_kobo,total_amount_kobo,due_date,membership_expires_on,payment_method,provider_reference)
  values(new_id,auth.uid(),branch.id,branch.premise_name,branch.premise_address,rate_year,trim(branch.zone),current_email,r.national_amount_kobo,r.state_amount_kobo,r.zonal_amount_kobo,penalty,base_amount+penalty,r.due_date,r.membership_expires_on,payment_kind,new_reference) ON CONFLICT DO NOTHING;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail)
  values(new_id,auth.uid(),'payment_created',jsonb_build_object('method',payment_kind,'year',rate_year,'pharmacy_id',branch.id,'zone',trim(branch.zone),'amount_kobo',base_amount+penalty)) ON CONFLICT DO NOTHING;
  return jsonb_build_object('payment_id',new_id,'reference',new_reference,'amount_kobo',base_amount+penalty,'email',current_email,'currency','NGN','due_date',r.due_date,'penalty_kobo',penalty);
end $$;
revoke all on function public.create_member_dues_payment(smallint,text,uuid) from public,anon;
grant execute on function public.create_member_dues_payment(smallint,text,uuid) to authenticated;

-- A human must match legacy records to a branch; do not guess from profile data.
CREATE OR REPLACE FUNCTION public.admin_assign_legacy_dues_branch(payment uuid, target_pharmacy uuid)
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_dues_payments; branch public.member_pharmacies;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  select * into p from public.member_dues_payments where id=payment for update;
  if not found or p.pharmacy_id is not null then raise exception 'Payment is not an unassigned legacy record'; end if;
  select * into branch from public.member_pharmacies where id=target_pharmacy and owner_user_id=p.user_id for update;
  if not found then raise exception 'The branch must belong to the member who made the payment'; end if;
  if lower(trim(branch.zone)) <> lower(trim(p.zone)) then raise exception 'Payment zone and branch zone differ. Investigate before assigning.'; end if;
  if p.status in ('pending','manual_pending','paid') and exists(
    select 1 from public.member_dues_payments d where d.pharmacy_id=branch.id
      and d.membership_year=p.membership_year and d.status in ('pending','manual_pending','paid')
  ) then raise exception 'This branch already has an open or paid payment for this year'; end if;
  update public.member_dues_payments set pharmacy_id=branch.id,pharmacy_name=branch.premise_name,
    pharmacy_address=branch.premise_address,updated_at=now() where id=p.id;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail)
  values(p.id,auth.uid(),'legacy_branch_assigned',jsonb_build_object('pharmacy_id',branch.id)) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.admin_assign_legacy_dues_branch(uuid,uuid) from public,anon;
grant execute on function public.admin_assign_legacy_dues_branch(uuid,uuid) to authenticated;

-- Report branch-based outstanding dues; unmatched legacy payments remain excluded until reconciled.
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
      count(*) filter(where profile_status='active' and exists(
        select 1 from public.member_pharmacies b where b.owner_user_id=p.user_id and b.status='active'
          and exists(select 1 from public.member_dues_rate_cards r where lower(r.zone)=lower(b.zone) and r.membership_year=local_year and r.active and r.zonal_configured)
          and not exists(select 1 from public.member_dues_payments d where d.pharmacy_id=b.id and d.membership_year=local_year and d.status='paid')
          and not exists(select 1 from public.member_dues_payments d where d.user_id=p.user_id and d.pharmacy_id is null and d.membership_year=local_year and d.status in ('pending','manual_pending','paid'))
      )) owing,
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
    from public.member_pharmacies b join public.member_profiles p on p.user_id=b.owner_user_id
    join public.member_dues_rate_cards r on lower(r.zone)=lower(b.zone) and r.membership_year=local_year and r.active and r.zonal_configured
    where b.status='active' and p.profile_status='active'
      and not exists(select 1 from public.member_dues_payments d where d.pharmacy_id=b.id and d.membership_year=local_year and d.status='paid')
      and not exists(select 1 from public.member_dues_payments d where d.user_id=p.user_id and d.pharmacy_id is null and d.membership_year=local_year and d.status in ('pending','manual_pending','paid'))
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
