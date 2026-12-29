-- Approved pharmacies have status 'active' (not 'approved'); monthly zonal levies leave the annual bill.
do $$ declare f record; def text; fixed text; begin
  for f in select p.oid, p.proname from pg_proc p where p.pronamespace='public'::regnamespace
    and p.proname in ('search_superintendent_pharmacies','request_superintendent','member_directory','create_member_dues_payment','member_suspension_dues_summary')
  loop
    def := pg_get_functiondef(f.oid);
    fixed := replace(replace(def,'p.status=''approved''','p.status=''active'''),'id=target and status=''approved''','id=target and status=''active''');
    fixed := regexp_replace(fixed,'(\ml\.active\M)','\1 and l.frequency<>''monthly''','g');
    if f.proname='create_member_dues_payment' and position('l.frequency' in fixed)=0 then raise exception 'Could not exclude monthly levies from annual dues'; end if;
    if fixed<>def then execute fixed; end if;
  end loop;
end $$;

CREATE TABLE IF NOT EXISTS public.member_levy_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  pharmacy_id uuid not null references public.member_pharmacies(id),
  levy_id uuid not null references public.member_dues_levies(id),
  period date not null check (extract(day from period)=1),
  zone text not null,
  name text not null,
  amount_kobo integer not null check (amount_kobo>0),
  provider_reference text not null unique,
  provider_txn text,
  status text not null default 'pending' check (status in ('pending','paid','duplicate')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
CREATE unique INDEX IF NOT EXISTS member_levy_paid_once on public.member_levy_payments(pharmacy_id,levy_id,period) where status='paid';
alter table public.member_levy_payments enable row level security;
revoke all on public.member_levy_payments from anon, authenticated;
grant select on public.member_levy_payments to authenticated;
DROP POLICY IF EXISTS "Payer and zone dues staff see levy payments" ON public.member_levy_payments;
create policy "Payer and zone dues staff see levy payments" on public.member_levy_payments for select to authenticated
  using (user_id=auth.uid() or public.can_manage_dues_zone(zone));

CREATE OR REPLACE FUNCTION public.create_levy_payment(target_pharmacy uuid, target_levy uuid, month date)
returns jsonb language plpgsql security definer set search_path=public as $$
declare branch member_pharmacies; levy member_dues_levies; mail text; new_id uuid := gen_random_uuid(); ref text;
  first_day date := date_trunc('month',month)::date;
begin
  select * into branch from member_pharmacies where id=target_pharmacy and owner_user_id=auth.uid() for update;
  if not found or branch.status not in ('active','pending_review') then raise exception 'Choose one of your eligible branches'; end if;
  select * into levy from member_dues_levies where id=target_levy and active and frequency='monthly' and scope='zonal'
    and lower(zone)=lower(trim(branch.zone)) and branch.practice_type=any(practice_types);
  if not found or levy.amount_kobo<=0 then raise exception 'This monthly levy does not apply to the branch'; end if;
  if extract(year from first_day)<>levy.membership_year then raise exception 'Choose a month in %', levy.membership_year; end if;
  if exists(select 1 from member_levy_payments where pharmacy_id=branch.id and levy_id=levy.id and period=first_day and status='paid')
    then raise exception 'That month is already paid'; end if;
  select lower(email) into mail from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if mail is null then raise exception 'Confirm your account email before paying dues'; end if;
  ref := 'ACPNL-'||replace(new_id::text,'-','');
  insert into member_levy_payments(id,user_id,pharmacy_id,levy_id,period,zone,name,amount_kobo,provider_reference)
  values(new_id,auth.uid(),branch.id,levy.id,first_day,levy.zone,levy.name,levy.amount_kobo,ref) ON CONFLICT DO NOTHING;
  return jsonb_build_object('reference',ref,'amount_kobo',levy.amount_kobo,'email',mail,'zone',levy.zone,'payment_id',new_id);
end $$;

CREATE OR REPLACE FUNCTION public.confirm_levy_payment(provider_ref text, provider_txn text, verified_amount bigint, verified_currency text)
returns void language plpgsql security definer set search_path=public as $$
declare item member_levy_payments;
begin
  select * into item from member_levy_payments where provider_reference=provider_ref for update;
  if not found then raise exception 'Payment not found'; end if;
  if item.status<>'pending' then return; end if;
  if verified_amount<>item.amount_kobo or verified_currency<>'NGN' then raise exception 'Amount mismatch'; end if;
  -- A second payment for the same month is kept as 'duplicate' so it can be refunded.
  update member_levy_payments m set provider_txn=confirm_levy_payment.provider_txn, paid_at=now(),
    status=case when exists(select 1 from member_levy_payments o where o.pharmacy_id=item.pharmacy_id and o.levy_id=item.levy_id and o.period=item.period and o.status='paid') then 'duplicate' else 'paid' end
  where m.id=item.id;
end $$;

CREATE OR REPLACE FUNCTION public.set_levy_frequency(target uuid, value text)
returns void language plpgsql security definer set search_path=public as $$
begin
  update member_dues_levies set frequency=value, updated_at=now() where id=target and scope='zonal' and can_manage_dues_zone(zone);
  if not found then raise exception 'You cannot change this levy'; end if;
end $$;

revoke all on function public.create_levy_payment(uuid,uuid,date), public.confirm_levy_payment(text,text,bigint,text), public.set_levy_frequency(uuid,text) from public, anon, authenticated;
grant execute on function public.create_levy_payment(uuid,uuid,date), public.set_levy_frequency(uuid,text) to authenticated;
grant execute on function public.confirm_levy_payment(text,text,bigint,text) to service_role;
