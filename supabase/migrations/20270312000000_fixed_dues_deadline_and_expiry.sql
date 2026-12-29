-- Annual dues are due by December 31. The resulting membership year expires
-- on March 31 of the following calendar year. Payment records keep their own
-- date and amount snapshots, so this only canonicalizes rate cards.
update public.member_dues_rate_cards
set due_date = make_date(membership_year::integer, 12, 31),
    membership_expires_on = make_date(membership_year::integer + 1, 3, 31),
    updated_at = now()
where due_date is distinct from make_date(membership_year::integer, 12, 31)
   or membership_expires_on is distinct from make_date(membership_year::integer + 1, 3, 31);

alter table public.member_dues_rate_cards
  drop constraint if exists member_dues_rate_cards_annual_dates;
ALTER TABLE public.member_dues_rate_cards DROP CONSTRAINT IF EXISTS member_dues_rate_cards_annual_dates;
ALTER TABLE public.member_dues_rate_cards DROP CONSTRAINT IF EXISTS member_dues_rate_cards_annual_dates;
alter table public.member_dues_rate_cards
  add constraint member_dues_rate_cards_annual_dates
  check (
    due_date = make_date(membership_year::integer, 12, 31)
    and membership_expires_on = make_date(membership_year::integer + 1, 3, 31)
  );

-- Keep the existing RPC signature for deployed clients, but reject attempts
-- to save a non-bylaw deadline or expiry date.
create or replace function public.admin_save_dues_rate(
  rate_year smallint,
  rate_zone text,
  national_kobo integer,
  state_kobo integer,
  rate_due_date date,
  expires_on date,
  rate_active boolean default true
)
returns uuid language plpgsql security definer set search_path=public as $$
declare saved_id uuid; expected_due date; expected_expiry date;
begin
  if not public.has_state_dues_access() then
    raise exception 'Executive or administrator required' using errcode='42501';
  end if;
  if rate_year not between 2026 and 2100 then raise exception 'Membership year is invalid'; end if;
  expected_due := make_date(rate_year::integer, 12, 31);
  expected_expiry := make_date(rate_year::integer + 1, 3, 31);
  if rate_zone is null or char_length(trim(rate_zone)) not between 1 and 120
     or national_kobo is null or national_kobo < 0
     or state_kobo is null or state_kobo < 0 then
    raise exception 'Dues rate values are invalid';
  end if;
  if rate_due_date is distinct from expected_due or expires_on is distinct from expected_expiry then
    raise exception 'Annual dues are due December 31 and membership expires March 31 of the following year';
  end if;
  insert into public.member_dues_rate_cards(
    membership_year,zone,national_amount_kobo,state_amount_kobo,zonal_amount_kobo,
    due_date,membership_expires_on,active
  ) values(rate_year,trim(rate_zone),national_kobo,state_kobo,0,expected_due,expected_expiry,rate_active)
  on conflict(membership_year,zone) do update set
    national_amount_kobo=excluded.national_amount_kobo,
    state_amount_kobo=excluded.state_amount_kobo,
    due_date=excluded.due_date,
    membership_expires_on=excluded.membership_expires_on,
    active=excluded.active,
    updated_at=now()
  returning id into saved_id;
  insert into public.member_dues_rate_events(actor_id,action,membership_year,zone,detail)
  values(auth.uid(),'rate_saved',rate_year,trim(rate_zone),jsonb_build_object(
    'national_kobo',national_kobo,'state_kobo',state_kobo,
    'due_date',expected_due,'expires_on',expected_expiry,'active',rate_active
  )) ON CONFLICT DO NOTHING;
  return saved_id;
end $$;
revoke all on function public.admin_save_dues_rate(smallint,text,integer,integer,date,date,boolean) from public,anon;
grant execute on function public.admin_save_dues_rate(smallint,text,integer,integer,date,date,boolean) to authenticated;

-- Durable idempotency key for the four annual reminder windows per channel.
create table if not exists public.member_dues_reminder_dispatches (
  membership_year smallint not null,
  days_before smallint not null check (days_before in (30,14,7,1)),
  channel text not null check (channel in ('email','sms','whatsapp')),
  campaign_id uuid not null references public.messaging_campaigns(id) on delete restrict,
  queued_at timestamptz not null default now(),
  primary key (membership_year,days_before,channel)
);
alter table public.member_dues_reminder_dispatches enable row level security;
revoke all on public.member_dues_reminder_dispatches from public,anon,authenticated;
grant all on public.member_dues_reminder_dispatches to service_role;
create table if not exists public.member_dues_reminder_runs (
  membership_year smallint not null,
  days_before smallint not null check (days_before in (30,14,7,1)),
  processed_at timestamptz not null default now(),
  primary key (membership_year,days_before)
);
alter table public.member_dues_reminder_runs enable row level security;
revoke all on public.member_dues_reminder_runs from public,anon,authenticated;
grant all on public.member_dues_reminder_runs to service_role;

-- Called by the existing authenticated cron worker once per day. Recipients
-- must already be messaging contacts with that channel enabled, respecting
-- the project's existing consent and suppression records.
create or replace function public.member_dues_queue_reminders(
  whatsapp_template text default '', whatsapp_language text default 'en_US'
)
returns integer language plpgsql security definer set search_path=public as $$
declare
  local_today date := (now() at time zone 'Africa/Lagos')::date;
  rate_year integer := extract(year from (now() at time zone 'Africa/Lagos'))::integer;
  days_left integer;
  channel_name text;
  admin_user uuid;
  campaign uuid;
  queued integer := 0;
  inserted integer := 0;
  run_inserted integer := 0;
  due_label text;
  reminder_body text;
begin
  select a.user_id into admin_user from public.admin_roles a where a.role='admin' order by a.created_at limit 1;
  if admin_user is null then raise exception 'Administrator account is required to queue dues reminders'; end if;
  days_left := make_date(rate_year,12,31)-local_today;
  if days_left not in (30,14,7,1) then return 0; end if;
  insert into public.member_dues_reminder_runs(membership_year,days_before)
  values(rate_year,days_left) on conflict do nothing;
  get diagnostics run_inserted = row_count;
  if run_inserted=0 then return 0; end if;
  due_label := 'December 31, '||rate_year::text;
  reminder_body := 'Hello {name}, ACPN Lagos annual dues are due by '||due_label||'. Please sign in to review and pay dues for each eligible pharmacy branch. A 50% late penalty applies from January 1, '||(rate_year+1)::text||'.';

  foreach channel_name in array array['email','sms','whatsapp']::text[] loop
    if channel_name='whatsapp' and coalesce(trim(whatsapp_template),'')='' then continue; end if;
    if exists(select 1 from public.member_dues_reminder_dispatches d where d.membership_year=rate_year and d.days_before=days_left and d.channel=channel_name) then continue; end if;

    insert into public.messaging_campaigns(title,subject,body,channels,zone,whatsapp_template_name,whatsapp_template_language,whatsapp_variables,scheduled_at,status,created_by)
    values('Annual dues reminder - '||rate_year||' - '||days_left||' days - '||channel_name,
      'ACPN Lagos annual dues deadline: December 31, '||rate_year,reminder_body,array[channel_name],
      '',coalesce(trim(whatsapp_template),''),coalesce(nullif(trim(whatsapp_language),''),'en_US'),
      jsonb_build_object('1',reminder_body||' {unsubscribe_url}'),now(),'scheduled',admin_user)
    returning id into campaign;

    insert into public.messaging_outbox(campaign_id,contact_id,full_name,zone,channel,destination,available_at)
    select campaign,t.id,t.full_name,t.zone,channel_name,
      case when channel_name='email' then lower(t.email) else t.phone end,now()
    from public.messaging_contacts t
    where channel_name=any(t.channels)
      and case when channel_name='email' then t.email is not null else t.phone is not null end
      and not exists(select 1 from public.messaging_suppressions s where s.channel=channel_name
        and s.destination=case when channel_name='email' then lower(t.email) else t.phone end)
      and exists(
        select 1 from public.member_profiles p
        join public.member_pharmacies b on b.owner_user_id=p.user_id and b.status in ('active','pending_review')
        join public.member_dues_rate_cards r on r.membership_year=rate_year and r.active and r.zonal_configured and lower(r.zone)=lower(trim(b.zone))
        where p.profile_status='active'
          and ((channel_name='email' and lower(coalesce(p.account_email,''))=lower(coalesce(t.email,''))) or
               (channel_name<>'email' and (case
                    when left(regexp_replace(coalesce(p.whatsapp_phone,''),'[^0-9]','','g'),1)='0'
                      then '234'||substr(regexp_replace(coalesce(p.whatsapp_phone,''),'[^0-9]','','g'),2)
                    when length(regexp_replace(coalesce(p.whatsapp_phone,''),'[^0-9]','','g'))=10
                      then '234'||regexp_replace(coalesce(p.whatsapp_phone,''),'[^0-9]','','g')
                    else regexp_replace(coalesce(p.whatsapp_phone,''),'[^0-9]','','g') end)=t.phone))
          and not exists(select 1 from public.member_dues_payments d where d.pharmacy_id=b.id and d.membership_year=rate_year and d.status='paid')
      )
    on conflict(campaign_id,channel,destination) do nothing;
    get diagnostics inserted = row_count;
    if inserted=0 then
      delete from public.messaging_campaigns where id=campaign;
      continue;
    end if;
    insert into public.member_dues_reminder_dispatches(membership_year,days_before,channel,campaign_id)
    values(rate_year,days_left,channel_name,campaign) ON CONFLICT DO NOTHING;
    queued := queued+inserted;
  end loop;
  return queued;
end $$;
revoke all on function public.member_dues_queue_reminders(text,text) from public,anon,authenticated;
grant execute on function public.member_dues_queue_reminders(text,text) to service_role;
