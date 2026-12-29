-- Annual ACPN Lagos dues, payment audit, manual proof review and secure receipts.
-- Monetary values use kobo; rate cards remain unconfigured until the approved schedule is entered.
CREATE TABLE IF NOT EXISTS public.member_dues_rate_cards (
  id uuid primary key default gen_random_uuid(),
  membership_year smallint not null check (membership_year between 2026 and 2100),
  zone text not null check (char_length(trim(zone)) between 1 and 120),
  national_amount_kobo integer not null check (national_amount_kobo >= 0),
  state_amount_kobo integer not null check (state_amount_kobo >= 0),
  zonal_amount_kobo integer not null check (zonal_amount_kobo >= 0),
  zonal_configured boolean not null default false,
  due_date date not null,
  membership_expires_on date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (membership_year, zone),
  check (membership_expires_on > due_date)
);
CREATE INDEX IF NOT EXISTS member_dues_rates_active_year on public.member_dues_rate_cards(membership_year, active);
alter table public.member_dues_rate_cards enable row level security;
revoke all on public.member_dues_rate_cards from public, anon, authenticated;
grant select on public.member_dues_rate_cards to authenticated;
DROP POLICY IF EXISTS "Authenticated members can read active dues rates" ON public.member_dues_rate_cards;
create policy "Authenticated members can read active dues rates"
  on public.member_dues_rate_cards for select to authenticated using (active or public.is_admin());
grant all on public.member_dues_rate_cards to service_role;

CREATE SEQUENCE IF NOT EXISTS public.member_dues_receipt_seq;
CREATE TABLE IF NOT EXISTS public.member_dues_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  membership_year smallint not null,
  zone text not null,
  payer_email text not null,
  national_amount_kobo integer not null check (national_amount_kobo >= 0),
  state_amount_kobo integer not null check (state_amount_kobo >= 0),
  zonal_amount_kobo integer not null check (zonal_amount_kobo >= 0),
  penalty_amount_kobo integer not null default 0 check (penalty_amount_kobo >= 0),
  total_amount_kobo integer not null check (total_amount_kobo > 0),
  due_date date not null,
  membership_expires_on date not null,
  payment_method text not null check (payment_method in ('paystack','manual_transfer','pos')),
  provider_reference text not null unique,
  provider_transaction_id text,
  status text not null default 'pending' check (status in ('pending','manual_pending','paid','failed','rejected','cancelled')),
  proof_object_path text,
  manual_review_note text not null default '' check (char_length(manual_review_note) <= 1000),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  receipt_number text unique,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total_amount_kobo = national_amount_kobo + state_amount_kobo + zonal_amount_kobo + penalty_amount_kobo),
  check (membership_expires_on > due_date),
  check (payment_method <> 'paystack' or status <> 'manual_pending')
);
CREATE INDEX IF NOT EXISTS member_dues_payments_owner on public.member_dues_payments(user_id, membership_year desc, created_at desc);
CREATE INDEX IF NOT EXISTS member_dues_payments_review on public.member_dues_payments(status, created_at) where status='manual_pending';
CREATE unique INDEX IF NOT EXISTS member_dues_payments_provider_tx on public.member_dues_payments(provider_transaction_id) where provider_transaction_id is not null;
CREATE unique INDEX IF NOT EXISTS member_dues_payments_paid_year on public.member_dues_payments(user_id,membership_year) where status='paid';
alter table public.member_dues_payments enable row level security;
revoke all on public.member_dues_payments from public, anon, authenticated;
grant select on public.member_dues_payments to authenticated;
DROP POLICY IF EXISTS "Members read their own dues payments and admins read all" ON public.member_dues_payments;
create policy "Members read their own dues payments and admins read all"
  on public.member_dues_payments for select to authenticated using (user_id=auth.uid() or public.is_admin());
grant all on public.member_dues_payments to service_role;

CREATE TABLE IF NOT EXISTS public.member_dues_payment_events (
  id bigint generated always as identity primary key,
  payment_id uuid not null references public.member_dues_payments(id) on delete restrict,
  actor_id uuid references auth.users(id),
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.member_dues_payment_events enable row level security;
revoke all on public.member_dues_payment_events from public, anon, authenticated;
grant select on public.member_dues_payment_events to authenticated;
DROP POLICY IF EXISTS "Admins can read dues payment audit" ON public.member_dues_payment_events;
create policy "Admins can read dues payment audit"
  on public.member_dues_payment_events for select to authenticated using (public.is_admin());
grant all on public.member_dues_payment_events to service_role;

CREATE TABLE IF NOT EXISTS public.member_dues_rate_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id),
  action text not null,
  membership_year smallint not null,
  zone text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.member_dues_rate_events enable row level security;
revoke all on public.member_dues_rate_events from public,anon,authenticated;
grant select on public.member_dues_rate_events to authenticated;
DROP POLICY IF EXISTS "Admins can read dues rate audit" ON public.member_dues_rate_events;
create policy "Admins can read dues rate audit" on public.member_dues_rate_events
  for select to authenticated using (public.is_admin());
grant all on public.member_dues_rate_events to service_role;

CREATE TABLE IF NOT EXISTS public.member_zone_leaders (
  user_id uuid not null references auth.users(id) on delete cascade,
  zone text not null check (char_length(trim(zone)) between 1 and 120),
  active boolean not null default true,
  assigned_by uuid not null references auth.users(id),
  assigned_at timestamptz not null default now(),
  primary key(user_id,zone)
);
alter table public.member_zone_leaders enable row level security;
revoke all on public.member_zone_leaders from public,anon,authenticated;
grant select on public.member_zone_leaders to authenticated;
DROP POLICY IF EXISTS "Admins and assigned leaders read zone assignments" ON public.member_zone_leaders;
create policy "Admins and assigned leaders read zone assignments" on public.member_zone_leaders
  for select to authenticated using (public.is_admin() or user_id=auth.uid());
grant all on public.member_zone_leaders to service_role;

CREATE TABLE IF NOT EXISTS public.member_zone_leader_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id),
  target_user uuid not null references auth.users(id),
  zone text not null,
  action text not null check (action in ('assigned','removed')),
  created_at timestamptz not null default now()
);
alter table public.member_zone_leader_events enable row level security;
revoke all on public.member_zone_leader_events from public,anon,authenticated;
grant select on public.member_zone_leader_events to authenticated;
DROP POLICY IF EXISTS "Admins can read zonal leader audit" ON public.member_zone_leader_events;
create policy "Admins can read zonal leader audit" on public.member_zone_leader_events
  for select to authenticated using (public.is_admin());
grant all on public.member_zone_leader_events to service_role;

create or replace function public.can_manage_dues_zone(target_zone text)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin')
  or exists(select 1 from public.member_zone_leaders where user_id=auth.uid() and active and lower(zone)=lower(trim(target_zone))) $$;
revoke all on function public.can_manage_dues_zone(text) from public,anon;
grant execute on function public.can_manage_dues_zone(text) to authenticated;

create or replace function public.admin_save_dues_rate(
  rate_year smallint, rate_zone text, national_kobo integer, state_kobo integer,
  rate_due_date date, expires_on date, rate_active boolean default true
) returns uuid language plpgsql security definer set search_path=public as $$
declare saved_id uuid;
begin
  if not exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin') then raise exception 'Administrator required' using errcode='42501'; end if;
  if rate_zone is null or char_length(trim(rate_zone)) not between 1 and 120 or rate_year is null or rate_year not between 2026 and 2100
    or national_kobo is null or national_kobo < 0 or state_kobo is null or state_kobo < 0
    or rate_due_date is null or expires_on is null or expires_on <= rate_due_date
    then
    raise exception 'Dues rate values are invalid';
  end if;
  insert into public.member_dues_rate_cards(membership_year,zone,national_amount_kobo,state_amount_kobo,zonal_amount_kobo,due_date,membership_expires_on,active)
  values (rate_year,trim(rate_zone),national_kobo,state_kobo,0,rate_due_date,expires_on,rate_active)
  on conflict (membership_year,zone) do update set national_amount_kobo=excluded.national_amount_kobo,
    state_amount_kobo=excluded.state_amount_kobo,
    due_date=excluded.due_date,membership_expires_on=excluded.membership_expires_on,active=excluded.active,updated_at=now()
  returning id into saved_id;
  insert into public.member_dues_rate_events(actor_id,action,membership_year,zone,detail)
  values(auth.uid(),'rate_saved',rate_year,trim(rate_zone),jsonb_build_object('national_kobo',national_kobo,'state_kobo',state_kobo,'due_date',rate_due_date,'expires_on',expires_on,'active',rate_active)) ON CONFLICT DO NOTHING;
  return saved_id;
end $$;
revoke all on function public.admin_save_dues_rate(smallint,text,integer,integer,date,date,boolean) from public,anon;
grant execute on function public.admin_save_dues_rate(smallint,text,integer,integer,date,date,boolean) to authenticated;

create or replace function public.admin_set_zone_leader(target_user uuid, target_zone text, enabled boolean)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin') then raise exception 'Administrator required' using errcode='42501'; end if;
  if char_length(trim(target_zone)) not between 1 and 120 then raise exception 'A valid zone is required'; end if;
  if enabled then
    insert into public.member_zone_leaders(user_id,zone,active,assigned_by,assigned_at)
    values(target_user,trim(target_zone),true,auth.uid(),now()) on conflict(user_id,zone) do update set active=true,assigned_by=auth.uid(),assigned_at=now();
  else
    update public.member_zone_leaders set active=false,assigned_by=auth.uid(),assigned_at=now() where user_id=target_user and lower(zone)=lower(trim(target_zone));
  end if;
  insert into public.member_zone_leader_events(actor_id,target_user,zone,action)
  values(auth.uid(),target_user,trim(target_zone),case when enabled then 'assigned' else 'removed' end) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.admin_set_zone_leader(uuid,text,boolean) from public,anon;
grant execute on function public.admin_set_zone_leader(uuid,text,boolean) to authenticated;

create or replace function public.zone_leader_save_zonal_dues(rate_year smallint, rate_zone text, zonal_kobo integer)
returns void language plpgsql security definer set search_path=public as $$
declare affected integer;
begin
  if not public.can_manage_dues_zone(rate_zone) then raise exception 'Assigned zonal leader or administrator required' using errcode='42501'; end if;
  if zonal_kobo is null or zonal_kobo < 0 then raise exception 'Zonal dues cannot be negative'; end if;
  update public.member_dues_rate_cards set zonal_amount_kobo=zonal_kobo,zonal_configured=true,updated_at=now()
  where membership_year=rate_year and lower(zone)=lower(trim(rate_zone)) and active;
  get diagnostics affected=row_count;
  if affected=0 then raise exception 'The administrator must configure national and state dues for this zone first'; end if;
  insert into public.member_dues_rate_events(actor_id,action,membership_year,zone,detail)
  values(auth.uid(),'zonal_amount_saved',rate_year,trim(rate_zone),jsonb_build_object('zonal_kobo',zonal_kobo)) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.zone_leader_save_zonal_dues(smallint,text,integer) from public,anon;
grant execute on function public.zone_leader_save_zonal_dues(smallint,text,integer) to authenticated;

create or replace function public.create_member_dues_payment(rate_year smallint, payment_kind text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare p public.member_profiles; r public.member_dues_rate_cards; current_email text; base_amount integer; penalty integer; new_id uuid; new_reference text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if payment_kind not in ('paystack','manual_transfer','pos') then raise exception 'Unsupported payment method'; end if;
  select * into p from public.member_profiles where user_id=auth.uid() for update;
  if not found then raise exception 'Complete your member profile before paying dues'; end if;
  if p.zone='' then raise exception 'Add your practice zone before paying dues'; end if;
  select lower(email) into current_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if current_email is null then raise exception 'Confirm your account email before paying dues'; end if;
  select * into r from public.member_dues_rate_cards where membership_year=rate_year and lower(zone)=lower(trim(p.zone)) and active;
  if not found then raise exception 'An approved dues rate is not configured for your zone and year'; end if;
  if not r.zonal_configured then raise exception 'Your zonal dues have not been entered by the zonal leader yet'; end if;
  base_amount := r.national_amount_kobo+r.state_amount_kobo+r.zonal_amount_kobo;
  if (now() at time zone 'Africa/Lagos')::date > r.due_date then penalty := round(base_amount*0.5)::integer; else penalty := 0; end if;
  if base_amount+penalty <= 0 then raise exception 'Dues rate must be greater than zero'; end if;
  if exists(select 1 from public.member_dues_payments where user_id=auth.uid() and membership_year=rate_year and status in ('pending','manual_pending','paid')) then
    raise exception 'A payment for this membership year is already pending or paid. Check payment history before trying again';
  end if;
  new_id := gen_random_uuid(); new_reference := 'ACPND-'||rate_year||'-'||replace(new_id::text,'-','');
  insert into public.member_dues_payments(id,user_id,membership_year,zone,payer_email,national_amount_kobo,state_amount_kobo,zonal_amount_kobo,penalty_amount_kobo,total_amount_kobo,due_date,membership_expires_on,payment_method,provider_reference)
  values(new_id,auth.uid(),rate_year,trim(p.zone),current_email,r.national_amount_kobo,r.state_amount_kobo,r.zonal_amount_kobo,penalty,base_amount+penalty,r.due_date,r.membership_expires_on,payment_kind,new_reference) ON CONFLICT DO NOTHING;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail)
  values(new_id,auth.uid(),'payment_created',jsonb_build_object('method',payment_kind,'year',rate_year,'zone',trim(p.zone),'amount_kobo',base_amount+penalty)) ON CONFLICT DO NOTHING;
  return jsonb_build_object('payment_id',new_id,'reference',new_reference,'amount_kobo',base_amount+penalty,'email',current_email,'currency','NGN','due_date',r.due_date,'penalty_kobo',penalty);
end $$;
revoke all on function public.create_member_dues_payment(smallint,text) from public,anon;
grant execute on function public.create_member_dues_payment(smallint,text) to authenticated;

create or replace function public.submit_manual_dues_payment(payment uuid, proof_path text)
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_dues_payments;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into p from public.member_dues_payments where id=payment and user_id=auth.uid() for update;
  if not found or p.status<>'pending' or p.payment_method='paystack' then raise exception 'Manual payment is not available for this record'; end if;
  if proof_path not like auth.uid()::text||'/'||payment::text||'/%' then raise exception 'Invalid proof location'; end if;
  if not exists(select 1 from storage.objects where bucket_id='member-payment-proofs' and name=proof_path) then raise exception 'Payment proof file was not found'; end if;
  update public.member_dues_payments set proof_object_path=proof_path,status='manual_pending',updated_at=now() where id=payment;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail) values(payment,auth.uid(),'manual_proof_submitted','{}'::jsonb) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.submit_manual_dues_payment(uuid,text) from public,anon;
grant execute on function public.submit_manual_dues_payment(uuid,text) to authenticated;

create or replace function public.fail_member_dues_payment(payment uuid, failure_reason text default 'provider_error')
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_dues_payments;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into p from public.member_dues_payments where id=payment and user_id=auth.uid() for update;
  if not found or p.status<>'pending' or p.payment_method<>'paystack' then raise exception 'Payment cannot be marked failed'; end if;
  update public.member_dues_payments set status='failed',updated_at=now() where id=payment;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail) values(payment,auth.uid(),'paystack_initialization_failed',jsonb_build_object('reason',left(failure_reason,120))) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.fail_member_dues_payment(uuid,text) from public,anon;
grant execute on function public.fail_member_dues_payment(uuid,text) to authenticated;

create or replace function public.cancel_member_dues_payment(payment uuid)
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_dues_payments;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into p from public.member_dues_payments where id=payment and user_id=auth.uid() for update;
  if not found or p.status<>'pending' or p.payment_method='paystack' then raise exception 'Only an unsubmitted manual payment can be cancelled'; end if;
  update public.member_dues_payments set status='cancelled',updated_at=now() where id=payment;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail)
    values(payment,auth.uid(),'payment_cancelled',jsonb_build_object('method',p.payment_method,'reference',p.provider_reference)) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.cancel_member_dues_payment(uuid) from public,anon;
grant execute on function public.cancel_member_dues_payment(uuid) to authenticated;

create or replace function public.fail_paystack_dues_payment(provider_ref text, provider_status text)
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_dues_payments;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  if provider_status not in ('failed','abandoned','reversed') then raise exception 'Provider status is not terminal'; end if;
  select * into p from public.member_dues_payments where provider_reference=provider_ref for update;
  if not found or p.status<>'pending' or p.payment_method<>'paystack' then return; end if;
  update public.member_dues_payments set status='failed',updated_at=now() where id=p.id;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail)
    values(p.id,null,'paystack_terminal_failure',jsonb_build_object('provider_status',provider_status)) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.fail_paystack_dues_payment(text,text) from public,anon,authenticated;
grant execute on function public.fail_paystack_dues_payment(text,text) to service_role;

create or replace function public.confirm_paystack_dues_payment(provider_ref text, provider_txn text, verified_amount integer, verified_currency text)
returns boolean language plpgsql security definer set search_path=public as $$
declare p public.member_dues_payments; next_receipt text;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  select * into p from public.member_dues_payments where provider_reference=provider_ref for update;
  if not found then raise exception 'Dues payment was not found'; end if;
  if p.status='paid' then return true; end if;
  if p.status<>'pending' or p.payment_method<>'paystack' or p.total_amount_kobo<>verified_amount or verified_currency<>'NGN' then raise exception 'Verified transaction does not match the dues payment'; end if;
  next_receipt := 'ACPN-'||p.membership_year||'-'||lpad(nextval('public.member_dues_receipt_seq')::text,8,'0');
  update public.member_dues_payments set status='paid',provider_transaction_id=provider_txn,receipt_number=next_receipt,paid_at=now(),updated_at=now() where id=p.id;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail) values(p.id,null,'paystack_confirmed',jsonb_build_object('transaction_id',provider_txn,'receipt_number',next_receipt)) ON CONFLICT DO NOTHING;
  return true;
end $$;
revoke all on function public.confirm_paystack_dues_payment(text,text,integer,text) from public,anon,authenticated;
grant execute on function public.confirm_paystack_dues_payment(text,text,integer,text) to service_role;

create or replace function public.review_manual_dues_payment(payment uuid, approve boolean, note text default '')
returns text language plpgsql security definer set search_path=public as $$
declare p public.member_dues_payments; next_receipt text; next_status text;
begin
  if char_length(note)>1000 then raise exception 'Review note is too long'; end if;
  select * into p from public.member_dues_payments where id=payment for update;
  if not found or p.status<>'manual_pending' then raise exception 'Manual payment is not awaiting review'; end if;
  if not public.can_manage_dues_zone(p.zone) then raise exception 'Assigned zonal leader or administrator required' using errcode='42501'; end if;
  if approve then
    next_receipt := 'ACPN-'||p.membership_year||'-'||lpad(nextval('public.member_dues_receipt_seq')::text,8,'0'); next_status:='paid';
    update public.member_dues_payments set status='paid',receipt_number=next_receipt,paid_at=now(),manual_review_note=trim(note),reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=payment;
  else
    next_status:='rejected'; update public.member_dues_payments set status='rejected',manual_review_note=trim(note),reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=payment;
  end if;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail) values(payment,auth.uid(),'manual_payment_reviewed',jsonb_build_object('approved',approve,'status',next_status,'note',trim(note),'receipt_number',next_receipt)) ON CONFLICT DO NOTHING;
  return next_status;
end $$;
revoke all on function public.review_manual_dues_payment(uuid,boolean,text) from public,anon;
grant execute on function public.review_manual_dues_payment(uuid,boolean,text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('member-payment-proofs','member-payment-proofs',false,5242880,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
DROP POLICY IF EXISTS "Members upload payment proof into their own folder" ON storage.objects;
create policy "Members upload payment proof into their own folder"
  on storage.objects for insert to authenticated with check (
    bucket_id='member-payment-proofs' and (storage.foldername(name))[1]=auth.uid()::text and
    exists(select 1 from public.member_dues_payments p where p.id::text=(storage.foldername(name))[2]
      and p.user_id=auth.uid() and p.status='pending' and p.payment_method in ('manual_transfer','pos'))
  );
DROP POLICY IF EXISTS "Members and admins view payment proofs" ON storage.objects;
create policy "Members and admins view payment proofs"
  on storage.objects for select to authenticated using (bucket_id='member-payment-proofs' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));
