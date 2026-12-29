-- Events, eligibility, pre-registration and PCN-confirmed attendance.
CREATE TABLE IF NOT EXISTS public.member_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check(char_length(trim(title)) between 3 and 200),
  description text not null default '' check(char_length(description)<=4000),
  event_type text not null check(event_type in ('meeting','cec','mcpd','other')),
  mode text not null check(mode in ('physical','virtual','hybrid')),
  venue text not null default '' check(char_length(venue)<=250),
  meeting_url text not null default '' check(char_length(meeting_url)<=1000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  fee_amount_kobo integer not null default 0 check(fee_amount_kobo>=0),
  credit_points numeric(6,2) not null default 0 check(credit_points>=0),
  registration_required boolean not null default true,
  access_scope text not null default 'all_members' check(access_scope in ('all_members','zone','member_class','practice_role')),
  access_value text not null default '' check(char_length(access_value)<=150),
  status text not null default 'draft' check(status in ('draft','published','cancelled','completed')),
  created_by uuid not null references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(ends_at>starts_at),
  check(access_scope='all_members' or char_length(trim(access_value))>0),
  check(mode='virtual' or char_length(trim(venue))>0),
  check(mode='physical' or char_length(trim(meeting_url))>0)
);
CREATE INDEX IF NOT EXISTS member_events_schedule on public.member_events(status,starts_at);
alter table public.member_events enable row level security;
revoke all on public.member_events from public,anon,authenticated;
grant select on public.member_events to authenticated;
grant insert(title,description,event_type,mode,venue,meeting_url,starts_at,ends_at,fee_amount_kobo,credit_points,registration_required,access_scope,access_value,status,created_by,updated_by)
  on public.member_events to authenticated;
grant update(title,description,event_type,mode,venue,meeting_url,starts_at,ends_at,fee_amount_kobo,credit_points,registration_required,access_scope,access_value,status,updated_by)
  on public.member_events to authenticated;

create or replace function public.can_access_member_event(target_event uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.member_events e join public.member_profiles p on p.user_id=auth.uid()
    where e.id=target_event and e.status='published' and p.profile_status='active'
      and case e.access_scope
        when 'all_members' then true
        when 'zone' then lower(p.zone)=lower(e.access_value)
        when 'member_class' then p.member_class=e.access_value
        when 'practice_role' then p.practice_role=e.access_value
        else false end
  ) or (public.is_admin() and exists(select 1 from public.member_events where id=target_event));
$$;
revoke all on function public.can_access_member_event(uuid) from public,anon;
grant execute on function public.can_access_member_event(uuid) to authenticated;
DROP POLICY IF EXISTS "Admins and eligible members read events" ON public.member_events;
create policy "Admins and eligible members read events" on public.member_events
  for select to authenticated using(public.can_access_member_event(id));
DROP POLICY IF EXISTS "Admins create member events" ON public.member_events;
create policy "Admins create member events" on public.member_events
  for insert to authenticated with check(public.is_admin() and created_by=auth.uid());
DROP POLICY IF EXISTS "Admins update member events" ON public.member_events;
create policy "Admins update member events" on public.member_events
  for update to authenticated using(public.is_admin()) with check(public.is_admin());
grant all on public.member_events to service_role;

CREATE TABLE IF NOT EXISTS public.member_event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.member_events(id) on delete restrict,
  user_id uuid not null references public.member_profiles(user_id) on delete restrict,
  status text not null default 'registered' check(status in ('registered','cancelled')),
  registered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(event_id,user_id)
);
CREATE INDEX IF NOT EXISTS member_event_registration_member on public.member_event_registrations(user_id,registered_at desc);
alter table public.member_event_registrations enable row level security;
revoke all on public.member_event_registrations from public,anon,authenticated;
grant select on public.member_event_registrations to authenticated;
DROP POLICY IF EXISTS "Members see their event registrations and admins see all" ON public.member_event_registrations;
create policy "Members see their event registrations and admins see all" on public.member_event_registrations
  for select to authenticated using(user_id=auth.uid() or public.is_admin());
grant all on public.member_event_registrations to service_role;

create or replace function public.register_for_member_event(target_event uuid)
returns text language plpgsql security definer set search_path=public as $$
declare e public.member_events;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if not exists(select 1 from public.member_profiles where user_id=auth.uid() and profile_status='active') then
    raise exception 'An active member profile is required to register' using errcode='42501';
  end if;
  if not public.can_access_member_event(target_event) then raise exception 'This event is not available to your member account' using errcode='42501'; end if;
  select * into e from public.member_events where id=target_event for update;
  if e.status<>'published' or now()>=e.starts_at then raise exception 'Registration is closed'; end if;
  insert into public.member_event_registrations(event_id,user_id,status,registered_at,updated_at)
    values(target_event,auth.uid(),'registered',now(),now())
  on conflict(event_id,user_id) do update set status='registered',registered_at=now(),updated_at=now();
  return 'registered';
end $$;
revoke all on function public.register_for_member_event(uuid) from public,anon;
grant execute on function public.register_for_member_event(uuid) to authenticated;

CREATE TABLE IF NOT EXISTS public.member_event_attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.member_events(id) on delete restrict,
  user_id uuid not null references public.member_profiles(user_id) on delete restrict,
  pcn_number text not null,
  checked_in_at timestamptz not null default now(),
  unique(event_id,user_id)
);
CREATE INDEX IF NOT EXISTS member_event_attendance_member on public.member_event_attendance(user_id,checked_in_at desc);
alter table public.member_event_attendance enable row level security;
revoke all on public.member_event_attendance from public,anon,authenticated;
grant select on public.member_event_attendance to authenticated;
DROP POLICY IF EXISTS "Members see their own attendance and admins see all" ON public.member_event_attendance;
create policy "Members see their own attendance and admins see all" on public.member_event_attendance
  for select to authenticated using(user_id=auth.uid() or public.is_admin());
grant all on public.member_event_attendance to service_role;

create or replace function public.member_event_check_in(target_event uuid, entered_pcn text)
returns table(event_title text,member_name text,premise_name text,zone text,checked_in_at timestamptz)
language plpgsql security definer set search_path=public as $$
declare p public.member_profiles; e public.member_events; normalized text; attendee_name text;
begin
  if auth.uid() is null then raise exception 'Sign in to mark attendance' using errcode='42501'; end if;
  select * into p from public.member_profiles where user_id=auth.uid() and profile_status='active';
  if not found then raise exception 'Not registered as an active member. Contact ACPN Lagos.'; end if;
  normalized:=regexp_replace(lower(trim(coalesce(entered_pcn,''))),'[^a-z0-9]','','g');
  if normalized='' or normalized<>regexp_replace(lower(p.pcn_number),'[^a-z0-9]','','g') then
    raise exception 'PCN number was not found on your active member profile. Contact ACPN Lagos.';
  end if;
  select * into e from public.member_events where id=target_event and status='published';
  if not found or not public.can_access_member_event(target_event) then raise exception 'Event not found or not available to your member account'; end if;
  if now()<e.starts_at or now()>e.ends_at then raise exception 'Attendance is only open during the event'; end if;
  if e.registration_required and not exists(select 1 from public.member_event_registrations r where r.event_id=target_event and r.user_id=auth.uid() and r.status='registered') then
    raise exception 'Register for this event before marking attendance';
  end if;
  insert into public.member_event_attendance(event_id,user_id,pcn_number)
    values(target_event,auth.uid(),p.pcn_number) on conflict(event_id,user_id) do nothing;
  attendee_name:=trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,'')));
  return query select e.title,attendee_name,p.premise_name,p.zone,a.checked_in_at
    from public.member_event_attendance a where a.event_id=target_event and a.user_id=auth.uid();
end $$;
revoke all on function public.member_event_check_in(uuid,text) from public,anon;
grant execute on function public.member_event_check_in(uuid,text) to authenticated;

CREATE SEQUENCE IF NOT EXISTS public.member_event_receipt_seq;
CREATE TABLE IF NOT EXISTS public.member_event_payments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.member_events(id) on delete restrict,
  user_id uuid not null references public.member_profiles(user_id) on delete restrict,
  payment_method text not null check(payment_method in ('paystack','manual_transfer','pos')),
  amount_kobo integer not null check(amount_kobo>0),
  payer_email text not null,
  provider_reference text not null unique,
  provider_transaction_id text,
  status text not null default 'pending' check(status in ('pending','manual_pending','paid','failed','rejected','cancelled')),
  receipt_number text unique,
  proof_object_path text,
  review_note text not null default '' check(char_length(review_note)<=800),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(payment_method<>'paystack' or status<>'manual_pending')
);
CREATE INDEX IF NOT EXISTS member_event_payments_member on public.member_event_payments(user_id,event_id,created_at desc);
CREATE INDEX IF NOT EXISTS member_event_payments_review on public.member_event_payments(status,created_at) where status='manual_pending';
CREATE unique INDEX IF NOT EXISTS member_event_payments_provider_tx on public.member_event_payments(provider_transaction_id) where provider_transaction_id is not null;
CREATE unique INDEX IF NOT EXISTS member_event_payments_paid_once on public.member_event_payments(event_id,user_id) where status='paid';
alter table public.member_event_payments enable row level security;
revoke all on public.member_event_payments from public,anon,authenticated;
grant select on public.member_event_payments to authenticated;
DROP POLICY IF EXISTS "Members read own event payments and admins read all" ON public.member_event_payments;
create policy "Members read own event payments and admins read all" on public.member_event_payments
  for select to authenticated using(user_id=auth.uid() or public.is_admin());
grant all on public.member_event_payments to service_role;

CREATE TABLE IF NOT EXISTS public.member_event_payment_events (
  id bigint generated always as identity primary key,
  payment_id uuid not null references public.member_event_payments(id) on delete restrict,
  actor_id uuid references auth.users(id),
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.member_event_payment_events enable row level security;
revoke all on public.member_event_payment_events from public,anon,authenticated;
grant select on public.member_event_payment_events to authenticated;
DROP POLICY IF EXISTS "Admins read event payment audit" ON public.member_event_payment_events;
create policy "Admins read event payment audit" on public.member_event_payment_events
  for select to authenticated using(public.is_admin());
grant all on public.member_event_payment_events to service_role;

create or replace function public.create_member_event_payment(target_event uuid,payment_kind text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare e public.member_events; p public.member_profiles; existing public.member_event_payments; account_email text; new_id uuid; ref text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if payment_kind not in ('paystack','manual_transfer','pos') then raise exception 'Unsupported payment method'; end if;
  select * into p from public.member_profiles where user_id=auth.uid() and profile_status='active';
  if not found then raise exception 'Active member profile required'; end if;
  select * into e from public.member_events where id=target_event and status='published';
  if not found or not public.can_access_member_event(target_event) then raise exception 'Event is not available to your account'; end if;
  if e.event_type not in ('cec','mcpd') then raise exception 'This event does not collect conference or MCPD payments'; end if;
  if e.fee_amount_kobo<=0 then raise exception 'No payment is due for this event'; end if;
  if now()>=e.starts_at then raise exception 'Payment is closed after the event begins'; end if;
  if e.registration_required and not exists(select 1 from public.member_event_registrations r where r.event_id=target_event and r.user_id=auth.uid() and r.status='registered') then
    raise exception 'Register for the event before paying';
  end if;
  select * into existing from public.member_event_payments x where x.event_id=target_event and x.user_id=auth.uid() and x.status in ('pending','manual_pending','paid') order by x.created_at desc limit 1 for update;
  if found then raise exception 'A payment for this event is already pending or confirmed'; end if;
  select lower(email) into account_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if account_email is null then raise exception 'Confirm your account email before payment'; end if;
  new_id:=gen_random_uuid();ref:='ACPNE-'||replace(new_id::text,'-','');
  insert into public.member_event_payments(id,event_id,user_id,payment_method,amount_kobo,payer_email,provider_reference)
    values(new_id,target_event,auth.uid(),payment_kind,e.fee_amount_kobo,account_email,ref) ON CONFLICT DO NOTHING;
  insert into public.member_event_payment_events(payment_id,actor_id,action,detail)
    values(new_id,auth.uid(),'payment_created',jsonb_build_object('event_id',target_event,'amount_kobo',e.fee_amount_kobo,'method',payment_kind)) ON CONFLICT DO NOTHING;
  return jsonb_build_object('payment_id',new_id,'amount_kobo',e.fee_amount_kobo,'email',account_email,'reference',ref,'currency','NGN');
end $$;
revoke all on function public.create_member_event_payment(uuid,text) from public,anon;
grant execute on function public.create_member_event_payment(uuid,text) to authenticated;

create or replace function public.submit_member_event_payment_proof(target_payment uuid,proof_path text)
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_event_payments;
begin
  select * into p from public.member_event_payments where id=target_payment and user_id=auth.uid() for update;
  if not found or auth.uid() is null or p.status<>'pending' or p.payment_method='paystack' then raise exception 'Manual payment is not available for this record'; end if;
  if proof_path not like auth.uid()::text||'/'||target_payment::text||'/%' then raise exception 'Invalid proof location'; end if;
  if not exists(select 1 from storage.objects where bucket_id='member-event-payment-proofs' and name=proof_path) then raise exception 'Payment proof file was not found'; end if;
  update public.member_event_payments set proof_object_path=proof_path,status='manual_pending',updated_at=now() where id=target_payment;
  insert into public.member_event_payment_events(payment_id,actor_id,action) values(target_payment,auth.uid(),'proof_submitted') ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.submit_member_event_payment_proof(uuid,text) from public,anon;
grant execute on function public.submit_member_event_payment_proof(uuid,text) to authenticated;

create or replace function public.fail_member_event_payment(target_payment uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  update public.member_event_payments set status='failed',updated_at=now()
  where id=target_payment and user_id=auth.uid() and payment_method='paystack' and status='pending';
  if not found then raise exception 'Payment cannot be marked failed'; end if;
  insert into public.member_event_payment_events(payment_id,actor_id,action) values(target_payment,auth.uid(),'paystack_initialization_failed') ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.fail_member_event_payment(uuid) from public,anon;
grant execute on function public.fail_member_event_payment(uuid) to authenticated;

create or replace function public.fail_paystack_member_event_payment(provider_ref text,provider_status text)
returns void language plpgsql security definer set search_path=public as $$
declare payment_id uuid;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  update public.member_event_payments set status='failed',updated_at=now()
    where provider_reference=provider_ref and payment_method='paystack' and status='pending' returning id into payment_id;
  if payment_id is not null then insert into public.member_event_payment_events(payment_id,action,detail)
    values(payment_id,'paystack_failed',jsonb_build_object('provider_status',provider_status)) ON CONFLICT DO NOTHING; end if;
end $$;
revoke all on function public.fail_paystack_member_event_payment(text,text) from public,anon,authenticated;
grant execute on function public.fail_paystack_member_event_payment(text,text) to service_role;

create or replace function public.confirm_paystack_member_event_payment(provider_ref text,provider_txn text,verified_amount integer,verified_currency text)
returns boolean language plpgsql security definer set search_path=public as $$
declare p public.member_event_payments; next_receipt text;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  select * into p from public.member_event_payments where provider_reference=provider_ref for update;
  if not found then raise exception 'Event payment not found'; end if;
  if p.status='paid' then return true; end if;
  if p.status<>'pending' or p.payment_method<>'paystack' or p.amount_kobo<>verified_amount or verified_currency<>'NGN' then raise exception 'Verified transaction does not match payment'; end if;
  next_receipt:='ACPN-E-'||lpad(nextval('public.member_event_receipt_seq')::text,8,'0');
  update public.member_event_payments set status='paid',provider_transaction_id=provider_txn,receipt_number=next_receipt,paid_at=now(),updated_at=now() where id=p.id;
  insert into public.member_event_payment_events(payment_id,action,detail) values(p.id,'paystack_confirmed',jsonb_build_object('receipt_number',next_receipt,'transaction_id',provider_txn)) ON CONFLICT DO NOTHING;
  return true;
end $$;
revoke all on function public.confirm_paystack_member_event_payment(text,text,integer,text) from public,anon,authenticated;
grant execute on function public.confirm_paystack_member_event_payment(text,text,integer,text) to service_role;

create or replace function public.review_member_event_payment(target_payment uuid,approved boolean,note text default '')
returns text language plpgsql security definer set search_path=public as $$
declare p public.member_event_payments; status_value text; next_receipt text;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if char_length(coalesce(note,''))>800 then raise exception 'Review note is too long'; end if;
  select * into p from public.member_event_payments where id=target_payment for update;
  if not found or p.status<>'manual_pending' then raise exception 'Manual event payment is not awaiting review'; end if;
  if approved then next_receipt:='ACPN-E-'||lpad(nextval('public.member_event_receipt_seq')::text,8,'0');status_value:='paid';
    update public.member_event_payments set status='paid',receipt_number=next_receipt,paid_at=now(),review_note=trim(note),reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=target_payment;
  else status_value:='rejected';update public.member_event_payments set status='rejected',review_note=trim(note),reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=target_payment;end if;
  insert into public.member_event_payment_events(payment_id,actor_id,action,detail) values(target_payment,auth.uid(),'manual_payment_reviewed',jsonb_build_object('approved',approved,'receipt_number',next_receipt,'note',trim(note))) ON CONFLICT DO NOTHING;
  return status_value;
end $$;
revoke all on function public.review_member_event_payment(uuid,boolean,text) from public,anon;
grant execute on function public.review_member_event_payment(uuid,boolean,text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('member-event-payment-proofs','member-event-payment-proofs',false,5242880,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
DROP POLICY IF EXISTS "Members upload event proof into their own payment folder" ON storage.objects;
create policy "Members upload event proof into their own payment folder" on storage.objects
  for insert to authenticated with check(bucket_id='member-event-payment-proofs' and (storage.foldername(name))[1]=auth.uid()::text and exists(
    select 1 from public.member_event_payments p where p.id::text=(storage.foldername(name))[2] and p.user_id=auth.uid() and p.status='pending' and p.payment_method in ('manual_transfer','pos')
  ));
DROP POLICY IF EXISTS "Members and admins read event payment proof" ON storage.objects;
create policy "Members and admins read event payment proof" on storage.objects
  for select to authenticated using(bucket_id='member-event-payment-proofs' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));

CREATE SEQUENCE IF NOT EXISTS public.member_event_certificate_seq;
CREATE TABLE IF NOT EXISTS public.member_event_certificates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.member_events(id) on delete restrict,
  user_id uuid not null references public.member_profiles(user_id) on delete restrict,
  certificate_type text not null check(certificate_type in ('participation','attendance')),
  certificate_number text not null unique,
  issued_by uuid not null references auth.users(id),
  issued_at timestamptz not null default now(),
  unique(event_id,user_id,certificate_type)
);
alter table public.member_event_certificates enable row level security;
revoke all on public.member_event_certificates from public,anon,authenticated;
grant select on public.member_event_certificates to authenticated;
DROP POLICY IF EXISTS "Members read own certificates and admins read all" ON public.member_event_certificates;
create policy "Members read own certificates and admins read all" on public.member_event_certificates
  for select to authenticated using(user_id=auth.uid() or public.is_admin());
grant all on public.member_event_certificates to service_role;

create or replace function public.member_available_events()
returns table(id uuid,title text,description text,event_type text,mode text,venue text,meeting_url text,starts_at timestamptz,ends_at timestamptz,fee_amount_kobo integer,credit_points numeric,registration_required boolean,registered boolean,attended boolean,payment_status text,receipt_number text,certificate_number text,attendance_certificate_number text)
language sql stable security definer set search_path=public as $$
  select e.id,e.title,e.description,e.event_type,e.mode,e.venue,e.meeting_url,e.starts_at,e.ends_at,e.fee_amount_kobo,e.credit_points,e.registration_required,
    coalesce(r.status='registered',false),exists(select 1 from public.member_event_attendance a where a.event_id=e.id and a.user_id=auth.uid()),
    (select p.status from public.member_event_payments p where p.event_id=e.id and p.user_id=auth.uid() order by p.created_at desc limit 1),
    (select p.receipt_number from public.member_event_payments p where p.event_id=e.id and p.user_id=auth.uid() and p.status='paid' order by p.paid_at desc limit 1),
    (select c.certificate_number from public.member_event_certificates c where c.event_id=e.id and c.user_id=auth.uid() and c.certificate_type='participation'),
    (select c.certificate_number from public.member_event_certificates c where c.event_id=e.id and c.user_id=auth.uid() and c.certificate_type='attendance')
  from public.member_events e
  left join public.member_event_registrations r on r.event_id=e.id and r.user_id=auth.uid()
  where public.can_access_member_event(e.id)
  order by e.starts_at desc
$$;
revoke all on function public.member_available_events() from public,anon;
grant execute on function public.member_available_events() to authenticated;

create or replace function public.admin_issue_member_event_certificates(target_event uuid,target_type text default 'participation')
returns integer language plpgsql security definer set search_path=public as $$
declare e public.member_events; inserted_count integer;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  select * into e from public.member_events where id=target_event and status='completed';
  if not found or e.event_type not in ('cec','mcpd') then raise exception 'Certificates can be issued only for completed CEC or MCPD events'; end if;
  if target_type not in ('participation','attendance') or (e.event_type='mcpd' and target_type<>'participation') then raise exception 'This certificate type is not available for this event'; end if;
  insert into public.member_event_certificates(event_id,user_id,certificate_type,certificate_number,issued_by)
  select target_event,a.user_id,target_type,'ACPN-'||upper(e.event_type)||'-'||upper(target_type)||'-'||lpad(nextval('public.member_event_certificate_seq')::text,8,'0'),auth.uid()
  from public.member_event_attendance a
  where a.event_id=target_event and (e.fee_amount_kobo=0 or exists(
    select 1 from public.member_event_payments p where p.event_id=a.event_id and p.user_id=a.user_id and p.status='paid'
  ))
  on conflict(event_id,user_id,certificate_type) do nothing;
  get diagnostics inserted_count=row_count;
  return inserted_count;
end $$;
revoke all on function public.admin_issue_member_event_certificates(uuid,text) from public,anon;
grant execute on function public.admin_issue_member_event_certificates(uuid,text) to authenticated;

create or replace function public.member_event_certificate(target_event uuid,certificate_kind text default 'participation')
returns table(certificate_number text,certificate_type text,event_title text,event_type text,member_name text,pcn_number text,starts_at timestamptz,credit_points numeric,issued_at timestamptz)
language sql stable security definer set search_path=public as $$
  select c.certificate_number,c.certificate_type,e.title,e.event_type,trim(concat_ws(' ',nullif(m.first_name,''),nullif(m.middle_names,''),nullif(m.surname,''))),m.pcn_number,e.starts_at,e.credit_points,c.issued_at
  from public.member_event_certificates c join public.member_events e on e.id=c.event_id join public.member_profiles m on m.user_id=c.user_id
  where c.event_id=target_event and c.user_id=auth.uid() and c.certificate_type=certificate_kind
$$;
revoke all on function public.member_event_certificate(uuid,text) from public,anon;
grant execute on function public.member_event_certificate(uuid,text) to authenticated;

create or replace function public.verify_member_event_certificate(number_to_check text)
returns table(valid boolean,certificate_number text,certificate_type text,event_title text,event_type text,member_name text,event_date date,credit_points numeric,issued_at timestamptz)
language sql stable security definer set search_path=public as $$
  select true,c.certificate_number,c.certificate_type,e.title,e.event_type,
    trim(concat_ws(' ',nullif(m.first_name,''),nullif(m.middle_names,''),nullif(m.surname,''))),
    (e.starts_at at time zone 'Africa/Lagos')::date,e.credit_points,c.issued_at
  from public.member_event_certificates c join public.member_events e on e.id=c.event_id
    join public.member_profiles m on m.user_id=c.user_id
  where c.certificate_number=upper(trim(number_to_check))
$$;
revoke all on function public.verify_member_event_certificate(text) from public;
grant execute on function public.verify_member_event_certificate(text) to anon,authenticated;

create or replace function public.member_event_history()
returns table(event_id uuid,title text,event_type text,starts_at timestamptz,checked_in_at timestamptz,zone text)
language sql stable security definer set search_path=public as $$
  select e.id,e.title,e.event_type,e.starts_at,a.checked_in_at,p.zone
  from public.member_event_attendance a join public.member_events e on e.id=a.event_id
    join public.member_profiles p on p.user_id=a.user_id
  where a.user_id=auth.uid() and p.profile_status='active'
  order by a.checked_in_at desc
$$;
revoke all on function public.member_event_history() from public,anon;
grant execute on function public.member_event_history() to authenticated;

create or replace function public.admin_event_attendance(target_event uuid,page_size integer default 100,page_offset integer default 0)
returns table(user_id uuid,member_name text,pcn_number text,premise_name text,zone text,lga text,registered boolean,attended boolean,checked_in_at timestamptz)
language plpgsql stable security definer set search_path=public as $$
declare e public.member_events;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  select * into e from public.member_events where id=target_event;
  if not found then raise exception 'Event not found'; end if;
  return query
  select p.user_id,trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,''))),p.pcn_number,p.premise_name,p.zone,p.lga,
    coalesce(r.status='registered',false),a.id is not null,a.checked_in_at
  from public.member_profiles p
  left join public.member_event_registrations r on r.event_id=target_event and r.user_id=p.user_id
  left join public.member_event_attendance a on a.event_id=target_event and a.user_id=p.user_id
  where p.profile_status='active'
    and case e.access_scope when 'all_members' then true when 'zone' then lower(p.zone)=lower(e.access_value)
      when 'member_class' then p.member_class=e.access_value when 'practice_role' then p.practice_role=e.access_value else false end
    and (not e.registration_required or r.status='registered')
  order by p.zone,p.surname,p.first_name,p.user_id
  limit greatest(1,least(coalesce(page_size,100),500)) offset greatest(coalesce(page_offset,0),0);
end $$;
revoke all on function public.admin_event_attendance(uuid,integer,integer) from public,anon;
grant execute on function public.admin_event_attendance(uuid,integer,integer) to authenticated;
