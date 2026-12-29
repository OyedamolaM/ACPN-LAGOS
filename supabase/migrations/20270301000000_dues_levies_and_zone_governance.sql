-- 2026 state dues were NGN 15,000. From 2027, state dues are NGN 20,000.
-- The annual state building levy is NGN 10,000 for retail and NGN 30,000 for
-- wholesale/distribution premises from 2027. Zonal leaders may add multiple
-- zone-specific levies, which are snapshotted on each payment.
alter table public.member_dues_payments
  ADD COLUMN IF NOT EXISTS building_levy_amount_kobo integer not null default 0 check (building_levy_amount_kobo>=0),
  ADD COLUMN IF NOT EXISTS additional_levies_amount_kobo integer not null default 0 check (additional_levies_amount_kobo>=0),
  ADD COLUMN IF NOT EXISTS levy_snapshot jsonb not null default '[]'::jsonb;
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid='public.member_dues_payments'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%total_amount_kobo%' and pg_get_constraintdef(oid) like '%penalty_amount_kobo%' loop
    execute format('alter table public.member_dues_payments drop constraint %I',c.conname);
  end loop;
end $$;
ALTER TABLE public.member_dues_payments DROP CONSTRAINT IF EXISTS member_dues_payments_total_components;
ALTER TABLE public.member_dues_payments DROP CONSTRAINT IF EXISTS member_dues_payments_total_components;
alter table public.member_dues_payments add constraint member_dues_payments_total_components check (
  total_amount_kobo=national_amount_kobo+state_amount_kobo+zonal_amount_kobo+
    building_levy_amount_kobo+additional_levies_amount_kobo+penalty_amount_kobo
);

CREATE TABLE IF NOT EXISTS public.member_dues_levies (
  id uuid primary key default gen_random_uuid(),
  membership_year smallint not null check(membership_year between 2026 and 2100),
  scope text not null check(scope in ('state','zonal')),
  zone text not null default '',
  name text not null check(char_length(trim(name)) between 2 and 120),
  amount_kobo integer not null check(amount_kobo>=0),
  practice_types text[] not null default array['retail','wholesale','distribution'],
  active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check((scope='state' and zone='') or (scope='zonal' and char_length(trim(zone)) between 1 and 120)),
  check(cardinality(practice_types)>0 and practice_types <@ array['retail','wholesale','distribution']::text[])
);
CREATE INDEX IF NOT EXISTS member_dues_levies_lookup on public.member_dues_levies(membership_year,scope,zone,active);
alter table public.member_dues_levies enable row level security;
revoke all on public.member_dues_levies from public,anon,authenticated;
grant select on public.member_dues_levies to authenticated;

insert into public.member_dues_levies(membership_year,scope,name,amount_kobo,practice_types)
values
  (2026,'state','Building levy',1000000,array['retail','wholesale','distribution']),
  (2027,'state','Building levy',1000000,array['retail']),
  (2027,'state','Building levy',3000000,array['wholesale','distribution'])
on conflict do nothing;
insert into public.member_dues_levies(membership_year,scope,name,amount_kobo,practice_types)
select years.year,'state','Building levy',fee.amount_kobo,fee.practice_types
from generate_series(2028,2100) as years(year)
cross join (values (1000000,array['retail']::text[]),(3000000,array['wholesale','distribution']::text[])) as fee(amount_kobo,practice_types) ON CONFLICT DO NOTHING;
update public.member_dues_rate_cards set state_amount_kobo=1500000,updated_at=now() where membership_year=2026;
update public.member_dues_rate_cards set state_amount_kobo=2000000,updated_at=now() where membership_year>=2027;
insert into public.member_dues_rate_cards(membership_year,zone,national_amount_kobo,state_amount_kobo,zonal_amount_kobo,zonal_configured,due_date,membership_expires_on,active)
select 2027,trim(z.zone),2000000,2000000,0,false,'2027-12-31'::date,'2028-03-31'::date,true
from (select zone from public.member_registry_2026 union select zone from public.member_profiles) z
where nullif(trim(z.zone),'') is not null
on conflict(membership_year,zone) do nothing;

CREATE TABLE IF NOT EXISTS public.member_official_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check(role in ('executive')),
  active boolean not null default true,
  assigned_by uuid not null references auth.users(id),
  assigned_at timestamptz not null default now(),
  primary key(user_id,role)
);
alter table public.member_official_roles enable row level security;
revoke all on public.member_official_roles from public,anon,authenticated;
grant select on public.member_official_roles to authenticated;
DROP POLICY IF EXISTS "Members see own official roles and administrators see all" ON public.member_official_roles;
create policy "Members see own official roles and administrators see all"
  on public.member_official_roles for select to authenticated using(user_id=auth.uid() or public.is_admin());
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin') $$;
revoke all on function public.is_super_admin() from public,anon;
grant execute on function public.is_super_admin() to authenticated;
create or replace function public.has_state_dues_access()
returns boolean language sql stable security definer set search_path=public
as $$ select public.is_admin() or exists(select 1 from public.member_official_roles where user_id=auth.uid() and role='executive' and active) $$;
revoke all on function public.has_state_dues_access() from public,anon;
grant execute on function public.has_state_dues_access() to authenticated;
drop policy if exists "Admins and assigned leaders read zone assignments" on public.member_zone_leaders;
DROP POLICY IF EXISTS "Dues staff read zone assignments" ON public.member_zone_leaders;
create policy "Dues staff read zone assignments" on public.member_zone_leaders for select to authenticated
  using(public.has_state_dues_access() or user_id=auth.uid());
create or replace function public.can_manage_dues_zone(target_zone text)
returns boolean language sql stable security definer set search_path=public
as $$ select public.is_admin() or exists(select 1 from public.member_zone_leaders where user_id=auth.uid() and active and lower(zone)=lower(trim(target_zone))) $$;
revoke all on function public.can_manage_dues_zone(text) from public,anon;
grant execute on function public.can_manage_dues_zone(text) to authenticated;
DROP POLICY IF EXISTS "Members see state or assigned zone levies" ON public.member_dues_levies;
create policy "Members see state or assigned zone levies"
  on public.member_dues_levies for select to authenticated using (
    public.has_state_dues_access()
    or (scope='state' and exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active'))
    or (scope='zonal' and (exists(select 1 from public.member_zone_leaders z where z.user_id=auth.uid() and z.active and lower(z.zone)=lower(member_dues_levies.zone))
      or exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active' and lower(p.zone)=lower(member_dues_levies.zone))))
  );
create or replace function public.assign_member_official_role(target_user uuid,target_role text,enabled boolean)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
  if target_role<>'executive' then raise exception 'Unsupported official role'; end if;
  if not exists(select 1 from public.member_profiles where user_id=target_user and profile_status='active') then raise exception 'Executive must be an active member'; end if;
  insert into public.member_official_roles(user_id,role,active,assigned_by,assigned_at)
    values(target_user,target_role,enabled,auth.uid(),now())
    on conflict(user_id,role) do update set active=excluded.active,assigned_by=auth.uid(),assigned_at=now();
end $$;
revoke all on function public.assign_member_official_role(uuid,text,boolean) from public,anon;
grant execute on function public.assign_member_official_role(uuid,text,boolean) to authenticated;

CREATE TABLE IF NOT EXISTS public.member_zone_leader_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  zone text not null check(char_length(trim(zone)) between 1 and 120),
  status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id), reviewed_at timestamptz,
  note text not null default '' check(char_length(note)<=800)
);
CREATE unique INDEX IF NOT EXISTS member_zone_leader_one_pending on public.member_zone_leader_requests(user_id,lower(zone)) where status='pending';
alter table public.member_zone_leader_requests enable row level security;
revoke all on public.member_zone_leader_requests from public,anon,authenticated;
grant select on public.member_zone_leader_requests to authenticated;
DROP POLICY IF EXISTS "Members see own leader requests and executives review requests" ON public.member_zone_leader_requests;
create policy "Members see own leader requests and executives review requests"
  on public.member_zone_leader_requests for select to authenticated using(user_id=auth.uid() or public.has_state_dues_access());
CREATE OR REPLACE FUNCTION public.request_zone_leader_role(target_zone text)
returns uuid language plpgsql security definer set search_path=public as $$
declare request_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if not exists(select 1 from public.member_profiles where user_id=auth.uid() and profile_status='active') then raise exception 'Active member account required'; end if;
  if not exists(select 1 from public.member_profiles where user_id=auth.uid() and profile_status='active' and lower(zone)=lower(trim(target_zone))) then raise exception 'You can request leadership for the zone on your member profile'; end if;
  insert into public.member_zone_leader_requests(user_id,zone) values(auth.uid(),trim(target_zone)) returning id into request_id;
  return request_id;
end $$;
revoke all on function public.request_zone_leader_role(text) from public,anon;
grant execute on function public.request_zone_leader_role(text) to authenticated;
CREATE OR REPLACE FUNCTION public.review_zone_leader_request(request_id uuid,decision text,review_note text default '')
returns void language plpgsql security definer set search_path=public as $$
declare req public.member_zone_leader_requests;
begin
  if not public.has_state_dues_access() then raise exception 'Executive or administrator required' using errcode='42501'; end if;
  if decision not in ('approved','rejected') or char_length(coalesce(review_note,''))>800 then raise exception 'Review decision is invalid'; end if;
  select * into req from public.member_zone_leader_requests where id=request_id and status='pending' for update;
  if not found then raise exception 'Pending zonal leader request not found'; end if;
  update public.member_zone_leader_requests set status=decision,reviewed_by=auth.uid(),reviewed_at=now(),note=trim(coalesce(review_note,'')) where id=req.id;
  if decision='approved' then
    insert into public.member_zone_leaders(user_id,zone,active,assigned_by,assigned_at)
      values(req.user_id,req.zone,true,auth.uid(),now()) on conflict(user_id,zone) do update set active=true,assigned_by=auth.uid(),assigned_at=now();
    insert into public.member_zone_leader_events(actor_id,target_user,zone,action) values(auth.uid(),req.user_id,req.zone,'assigned') ON CONFLICT DO NOTHING;
  else
    insert into public.member_zone_leader_events(actor_id,target_user,zone,action) values(auth.uid(),req.user_id,req.zone,'removed') ON CONFLICT DO NOTHING;
  end if;
end $$;
revoke all on function public.review_zone_leader_request(uuid,text,text) from public,anon;
grant execute on function public.review_zone_leader_request(uuid,text,text) to authenticated;

drop policy if exists "Authenticated members can read active dues rates" on public.member_dues_rate_cards;
DROP POLICY IF EXISTS "Members see own zone rates and state dues staff see all" ON public.member_dues_rate_cards;
create policy "Members see own zone rates and state dues staff see all"
  on public.member_dues_rate_cards for select to authenticated using(
    public.has_state_dues_access() or exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active' and lower(p.zone)=lower(member_dues_rate_cards.zone))
    or exists(select 1 from public.member_zone_leaders z where z.user_id=auth.uid() and z.active and lower(z.zone)=lower(member_dues_rate_cards.zone))
  );
drop policy if exists "Members read their own dues payments and admins read all" on public.member_dues_payments;
DROP POLICY IF EXISTS "Members and authorized dues staff read payments" ON public.member_dues_payments;
create policy "Members and authorized dues staff read payments"
  on public.member_dues_payments for select to authenticated using(
    user_id=auth.uid() or public.has_state_dues_access() or public.can_manage_dues_zone(zone)
  );
drop policy if exists "Admins can read dues rate audit" on public.member_dues_rate_events;
DROP POLICY IF EXISTS "State dues staff can read rate audit" ON public.member_dues_rate_events;
create policy "State dues staff can read rate audit" on public.member_dues_rate_events for select to authenticated
  using(public.has_state_dues_access());
drop policy if exists "Members and admins view payment proofs" on storage.objects;
DROP POLICY IF EXISTS "Members and assigned dues staff view payment proofs" ON storage.objects;
create policy "Members and assigned dues staff view payment proofs"
  on storage.objects for select to authenticated using(
    bucket_id='member-payment-proofs' and (
      (storage.foldername(name))[1]=auth.uid()::text or exists(
        select 1 from public.member_dues_payments p where p.id::text=(storage.foldername(name))[2]
          and (public.has_state_dues_access() or public.can_manage_dues_zone(p.zone))
      )
    )
  );

create or replace function public.member_state_dues_overview()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if not public.has_state_dues_access() then raise exception 'Executive or administrator required' using errcode='42501'; end if;
  select jsonb_build_object('rates',coalesce((select jsonb_agg(to_jsonb(r) order by r.membership_year desc,r.zone) from public.member_dues_rate_cards r),'[]'::jsonb),
    'collections',coalesce((select jsonb_agg(to_jsonb(c) order by c.membership_year desc,c.zone) from (
      select membership_year,zone,count(*) filter(where status='paid') paid_branches,
        coalesce(sum(total_amount_kobo) filter(where status='paid'),0) collected_kobo,
        coalesce(sum(building_levy_amount_kobo) filter(where status='paid'),0) building_levy_collected_kobo
      from public.member_dues_payments group by membership_year,zone
    ) c),'[]'::jsonb)) into result;
  return result;
end $$;
revoke all on function public.member_state_dues_overview() from public,anon;
grant execute on function public.member_state_dues_overview() to authenticated;

CREATE OR REPLACE FUNCTION public.executive_pending_zone_leader_requests()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if not public.has_state_dues_access() then raise exception 'Executive or administrator required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'user_id',q.user_id,'zone',q.zone,'status',q.status,
    'requested_at',q.requested_at,'full_name',concat_ws(' ',p.first_name,p.middle_names,p.surname),
    'pcn_number',p.pcn_number,'email',p.account_email) order by q.requested_at),'[]'::jsonb)
  into result from public.member_zone_leader_requests q join public.member_profiles p on p.user_id=q.user_id where q.status='pending';
  return result;
end $$;
revoke all on function public.executive_pending_zone_leader_requests() from public,anon;
grant execute on function public.executive_pending_zone_leader_requests() to authenticated;

CREATE OR REPLACE FUNCTION public.zone_leader_save_zonal_levy(rate_year smallint,rate_zone text,levy_name text,levy_kobo integer,levy_practice_types text[] default array['retail','wholesale','distribution'])
returns uuid language plpgsql security definer set search_path=public as $$
declare saved uuid;
begin
  if not public.can_manage_dues_zone(rate_zone) then raise exception 'Assigned zonal leader or administrator required' using errcode='42501'; end if;
  if levy_name is null or char_length(trim(levy_name)) not between 2 and 120 or levy_kobo is null or levy_kobo<0 then raise exception 'Levy name and amount are required'; end if;
  if cardinality(levy_practice_types)=0 or not levy_practice_types <@ array['retail','wholesale','distribution']::text[] then raise exception 'Practice types are invalid'; end if;
  insert into public.member_dues_levies(membership_year,scope,zone,name,amount_kobo,practice_types,created_by)
    values(rate_year,'zonal',trim(rate_zone),trim(levy_name),levy_kobo,levy_practice_types,auth.uid()) returning id into saved;
  return saved;
end $$;
revoke all on function public.zone_leader_save_zonal_levy(smallint,text,text,integer,text[]) from public,anon;
grant execute on function public.zone_leader_save_zonal_levy(smallint,text,text,integer,text[]) to authenticated;
CREATE OR REPLACE FUNCTION public.zone_leader_remove_zonal_levy(levy_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare l public.member_dues_levies;
begin
  select * into l from public.member_dues_levies where id=levy_id and scope='zonal' for update;
  if not found or not public.can_manage_dues_zone(l.zone) then raise exception 'Assigned zonal leader or administrator required' using errcode='42501'; end if;
  update public.member_dues_levies set active=false,updated_at=now() where id=l.id;
end $$;
revoke all on function public.zone_leader_remove_zonal_levy(uuid) from public,anon;
grant execute on function public.zone_leader_remove_zonal_levy(uuid) to authenticated;

-- Admins and executives set national/state rates; zonal amounts remain leader managed.
create or replace function public.admin_save_dues_rate(rate_year smallint,rate_zone text,national_kobo integer,state_kobo integer,rate_due_date date,expires_on date,rate_active boolean default true)
returns uuid language plpgsql security definer set search_path=public as $$
declare saved_id uuid;
begin
  if not public.has_state_dues_access() then raise exception 'Executive or administrator required' using errcode='42501'; end if;
  if rate_zone is null or char_length(trim(rate_zone)) not between 1 and 120 or rate_year not between 2026 and 2100 or national_kobo<0 or state_kobo<0 or rate_due_date is null or expires_on<=rate_due_date then raise exception 'Dues rate values are invalid'; end if;
  insert into public.member_dues_rate_cards(membership_year,zone,national_amount_kobo,state_amount_kobo,zonal_amount_kobo,due_date,membership_expires_on,active)
  values(rate_year,trim(rate_zone),national_kobo,state_kobo,0,rate_due_date,expires_on,rate_active)
  on conflict(membership_year,zone) do update set national_amount_kobo=excluded.national_amount_kobo,state_amount_kobo=excluded.state_amount_kobo,due_date=excluded.due_date,membership_expires_on=excluded.membership_expires_on,active=excluded.active,updated_at=now() returning id into saved_id;
  insert into public.member_dues_rate_events(actor_id,action,membership_year,zone,detail) values(auth.uid(),'rate_saved',rate_year,trim(rate_zone),jsonb_build_object('national_kobo',national_kobo,'state_kobo',state_kobo,'due_date',rate_due_date,'expires_on',expires_on,'active',rate_active)) ON CONFLICT DO NOTHING;
  return saved_id;
end $$;

-- Lock down direct zonal assignments: new leaders are approved by executives.
create or replace function public.admin_set_zone_leader(target_user uuid,target_zone text,enabled boolean)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
  if enabled then
    if not exists(select 1 from public.member_profiles where user_id=target_user and profile_status='active') then raise exception 'Leader must be an active member'; end if;
    insert into public.member_zone_leaders(user_id,zone,active,assigned_by) values(target_user,trim(target_zone),true,auth.uid()) on conflict(user_id,zone) do update set active=true,assigned_by=auth.uid(),assigned_at=now();
  else update public.member_zone_leaders set active=false,assigned_by=auth.uid(),assigned_at=now() where user_id=target_user and lower(zone)=lower(trim(target_zone)); end if;
end $$;

-- Snapshot practice-specific state building levy and all active zone levies.
create or replace function public.create_member_dues_payment(rate_year smallint,payment_kind text,target_pharmacy uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare branch public.member_pharmacies; r public.member_dues_rate_cards; current_email text; base_amount integer; penalty integer; building_levy integer; extra_levies integer; snapshot jsonb; new_id uuid; new_reference text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if payment_kind not in ('paystack','manual_transfer','pos') then raise exception 'Unsupported payment method'; end if;
  select * into branch from public.member_pharmacies where id=target_pharmacy and owner_user_id=auth.uid() for update;
  if not found or branch.status not in ('active','pending_review') then raise exception 'Choose an eligible pharmacy branch owned by this account'; end if;
  select lower(email) into current_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if current_email is null then raise exception 'Confirm your account email before paying dues'; end if;
  if exists(select 1 from public.member_dues_payments where user_id=auth.uid() and membership_year=rate_year and pharmacy_id is null and status in ('pending','manual_pending','paid')) then raise exception 'An earlier payment for this year is not linked to a branch. Contact ACPN Lagos to reconcile it.'; end if;
  select * into r from public.member_dues_rate_cards where membership_year=rate_year and lower(zone)=lower(trim(branch.zone)) and active;
  if not found or not r.zonal_configured then raise exception 'National, state and zonal dues are not yet configured for this branch'; end if;
  select coalesce(sum(l.amount_kobo),0),coalesce(jsonb_agg(jsonb_build_object('name',l.name,'amount_kobo',l.amount_kobo,'scope',l.scope) order by l.scope,l.name),'[]'::jsonb)
    into extra_levies,snapshot from public.member_dues_levies l where l.membership_year=rate_year and l.active and branch.practice_type=any(l.practice_types)
      and (l.scope='state' or (l.scope='zonal' and lower(l.zone)=lower(trim(branch.zone))));
  select coalesce(sum(amount_kobo),0) into building_levy from public.member_dues_levies where membership_year=rate_year and active and scope='state' and name='Building levy' and branch.practice_type=any(practice_types);
  -- Building levy is included in the state line item total but also shown separately on receipts.
  extra_levies:=extra_levies-building_levy;
  base_amount:=r.national_amount_kobo+r.state_amount_kobo+r.zonal_amount_kobo+building_levy+extra_levies;
  if (now() at time zone 'Africa/Lagos')::date>r.due_date then penalty:=round(base_amount*0.5)::integer; else penalty:=0; end if;
  if base_amount+penalty<=0 then raise exception 'Dues rate must be greater than zero'; end if;
  if exists(select 1 from public.member_dues_payments where pharmacy_id=branch.id and membership_year=rate_year and status in ('pending','manual_pending','paid')) then raise exception 'A payment for this branch and year is already pending or paid'; end if;
  new_id:=gen_random_uuid();new_reference:='ACPND-'||rate_year||'-'||replace(new_id::text,'-','');
  insert into public.member_dues_payments(id,user_id,pharmacy_id,pharmacy_name,pharmacy_address,membership_year,zone,payer_email,national_amount_kobo,state_amount_kobo,zonal_amount_kobo,building_levy_amount_kobo,additional_levies_amount_kobo,levy_snapshot,penalty_amount_kobo,total_amount_kobo,due_date,membership_expires_on,payment_method,provider_reference)
  values(new_id,auth.uid(),branch.id,branch.premise_name,branch.premise_address,rate_year,trim(branch.zone),current_email,r.national_amount_kobo,r.state_amount_kobo,r.zonal_amount_kobo,building_levy,extra_levies,snapshot,penalty,base_amount+penalty,r.due_date,r.membership_expires_on,payment_kind,new_reference) ON CONFLICT DO NOTHING;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail) values(new_id,auth.uid(),'payment_created',jsonb_build_object('method',payment_kind,'year',rate_year,'pharmacy_id',branch.id,'practice_type',branch.practice_type,'levies',snapshot,'amount_kobo',base_amount+penalty)) ON CONFLICT DO NOTHING;
  return jsonb_build_object('payment_id',new_id,'reference',new_reference,'amount_kobo',base_amount+penalty,'email',current_email,'currency','NGN','due_date',r.due_date,'penalty_kobo',penalty);
end $$;
revoke all on function public.create_member_dues_payment(smallint,text,uuid) from public,anon;
grant execute on function public.create_member_dues_payment(smallint,text,uuid) to authenticated;
