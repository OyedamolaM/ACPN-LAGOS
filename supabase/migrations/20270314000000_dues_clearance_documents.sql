-- Reassert the current payment calculation: only Lagos State annual dues
-- receive the 50% late penalty. Also add auditable clearance downloads.

-- The building levy remains payable after the annual deadline, but the 50%
-- late penalty applies only to Lagos State annual dues.
create or replace function public.create_member_dues_payment(
  rate_year smallint,
  payment_kind text,
  target_pharmacy uuid
)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  branch public.member_pharmacies;
  r public.member_dues_rate_cards;
  current_email text;
  annual_base integer;
  total_base integer;
  penalty integer;
  building_levy integer;
  extra_levies integer;
  snapshot jsonb;
  new_id uuid;
  new_reference text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if payment_kind not in ('paystack','manual_transfer','pos') then raise exception 'Unsupported payment method'; end if;
  select * into branch from public.member_pharmacies where id=target_pharmacy and owner_user_id=auth.uid() for update;
  if not found or branch.status not in ('active','pending_review') then raise exception 'Choose an eligible pharmacy branch owned by this account'; end if;
  select lower(email) into current_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if current_email is null then raise exception 'Confirm your account email before paying dues'; end if;
  if exists(select 1 from public.member_dues_payments where user_id=auth.uid() and membership_year=rate_year and pharmacy_id is null and status in ('pending','manual_pending','paid')) then
    raise exception 'An earlier payment for this year is not linked to a branch. Contact ACPN Lagos to reconcile it.';
  end if;
  select * into r from public.member_dues_rate_cards
    where membership_year=rate_year and lower(zone)=lower(trim(branch.zone)) and active;
  if not found or not r.zonal_configured then raise exception 'National, state and zonal dues are not yet configured for this branch'; end if;
  select coalesce(sum(l.amount_kobo),0),
    coalesce(jsonb_agg(jsonb_build_object('name',l.name,'amount_kobo',l.amount_kobo,'scope',l.scope) order by l.scope,l.name),'[]'::jsonb)
  into extra_levies,snapshot
  from public.member_dues_levies l
  where l.membership_year=rate_year and l.active
    and branch.practice_type=any(l.practice_types)
    and (l.scope='state' or (l.scope='zonal' and lower(l.zone)=lower(trim(branch.zone))));
  select coalesce(sum(amount_kobo),0) into building_levy
  from public.member_dues_levies
  where membership_year=rate_year and active and scope='state' and name='Building levy'
    and branch.practice_type=any(practice_types);
  extra_levies:=extra_levies-building_levy;

  annual_base:=r.state_amount_kobo;
  total_base:=r.national_amount_kobo+r.state_amount_kobo+r.zonal_amount_kobo+building_levy+extra_levies;
  if (now() at time zone 'Africa/Lagos')::date>r.due_date then
    penalty:=round(annual_base*0.5)::integer;
  else
    penalty:=0;
  end if;
  if total_base+penalty<=0 then raise exception 'Dues rate must be greater than zero'; end if;
  if exists(select 1 from public.member_dues_payments where pharmacy_id=branch.id and membership_year=rate_year and status in ('pending','manual_pending','paid')) then
    raise exception 'A payment for this branch and year is already pending or paid';
  end if;
  new_id:=gen_random_uuid();
  new_reference:='ACPND-'||rate_year||'-'||replace(new_id::text,'-','');
  insert into public.member_dues_payments(
    id,user_id,pharmacy_id,pharmacy_name,pharmacy_address,membership_year,zone,payer_email,
    national_amount_kobo,state_amount_kobo,zonal_amount_kobo,building_levy_amount_kobo,
    additional_levies_amount_kobo,levy_snapshot,penalty_amount_kobo,total_amount_kobo,
    due_date,membership_expires_on,payment_method,provider_reference
  ) values(
    new_id,auth.uid(),branch.id,branch.premise_name,branch.premise_address,rate_year,trim(branch.zone),current_email,
    r.national_amount_kobo,r.state_amount_kobo,r.zonal_amount_kobo,building_levy,
    extra_levies,snapshot,penalty,total_base+penalty,r.due_date,r.membership_expires_on,payment_kind,new_reference
  ) ON CONFLICT DO NOTHING;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail)
  values(new_id,auth.uid(),'payment_created',jsonb_build_object(
    'method',payment_kind,'year',rate_year,'pharmacy_id',branch.id,'practice_type',branch.practice_type,
    'levies',snapshot,'penalty_basis_kobo',annual_base,'national_zonal_building_and_additional_levies_excluded_from_penalty',r.national_amount_kobo+r.zonal_amount_kobo+building_levy+extra_levies,
    'amount_kobo',total_base+penalty
  )) ON CONFLICT DO NOTHING;
  return jsonb_build_object(
    'payment_id',new_id,'reference',new_reference,'amount_kobo',total_base+penalty,
    'email',current_email,'currency','NGN','due_date',r.due_date,'penalty_kobo',penalty
  );
end $$;
revoke all on function public.create_member_dues_payment(smallint,text,uuid) from public,anon;
grant execute on function public.create_member_dues_payment(smallint,text,uuid) to authenticated;
-- Reassert the current payment calculation: only Lagos State annual dues
-- receive the 50% late penalty. Also add auditable clearance downloads.


-- A clearance document is issued only for a confirmed payment and an active
-- member profile. Every member or administrator download is auditable.
create or replace function public.member_log_dues_clearance_download(payment uuid)
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_dues_payments;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into p from public.member_dues_payments where id=payment for update;
  if not found or p.status<>'paid' or p.receipt_number is null or p.paid_at is null then
    raise exception 'Confirmed dues payment not found';
  end if;
  if p.user_id<>auth.uid() and not public.is_admin() then
    raise exception 'Payment owner or administrator required' using errcode='42501';
  end if;
  if not exists(select 1 from public.member_profiles m where m.user_id=p.user_id and m.profile_status='active') then
    raise exception 'Active membership approval is required before clearance';
  end if;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail)
  values(p.id,auth.uid(),'clearance_downloaded',jsonb_build_object('receipt_number',p.receipt_number)) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.member_log_dues_clearance_download(uuid) from public,anon;
grant execute on function public.member_log_dues_clearance_download(uuid) to authenticated;
