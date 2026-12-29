-- Conference publicity uses its own imported address book, never survey tables.
CREATE TABLE IF NOT EXISTS public.messaging_contacts (
  id uuid primary key default gen_random_uuid(),
  contact_key text not null unique,
  full_name text not null check (length(full_name) between 1 and 150),
  email text check (email is null or (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  phone text check (phone is null or phone ~ '^[1-9][0-9]{6,14}$'),
  zone text not null default '' check (length(zone) <= 120),
  channels text[] not null default '{}' check (channels <@ array['email','sms','whatsapp']::text[]),
  consent_source text not null check (length(consent_source) between 1 and 300),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (email is not null or phone is not null)
);
CREATE TABLE IF NOT EXISTS public.messaging_suppressions (
  channel text not null check (channel in ('email','sms','whatsapp')),
  destination text not null,
  created_at timestamptz not null default now(),
  primary key (channel, destination)
);
CREATE TABLE IF NOT EXISTS public.messaging_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 180),
  subject text not null default '' check (length(subject) <= 180),
  body text not null check (length(body) between 1 and 3000),
  channels text[] not null check (cardinality(channels) between 1 and 3 and channels <@ array['email','sms','whatsapp']::text[]),
  zone text not null default '' check (length(zone) <= 120),
  whatsapp_template_id text not null default '' check (length(whatsapp_template_id) <= 200),
  whatsapp_variables jsonb not null default '{}' check (jsonb_typeof(whatsapp_variables) = 'object' and octet_length(whatsapp_variables::text) <= 5000),
  scheduled_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','scheduled','completed','cancelled')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
CREATE TABLE IF NOT EXISTS public.messaging_outbox (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.messaging_campaigns(id),
  contact_id uuid not null references public.messaging_contacts(id),
  full_name text not null,
  zone text not null,
  channel text not null check (channel in ('email','sms','whatsapp')),
  destination text not null,
  status text not null default 'pending' check (status in ('pending','sending','accepted','delivered','failed','review','suppressed','cancelled')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  last_attempt_at timestamptz,
  provider_id text,
  error text,
  updated_at timestamptz not null default now(),
  unique (campaign_id, channel, destination)
);
CREATE INDEX IF NOT EXISTS messaging_outbox_pending on public.messaging_outbox(available_at) where status = 'pending';
CREATE INDEX IF NOT EXISTS messaging_outbox_provider on public.messaging_outbox(provider_id);
CREATE INDEX IF NOT EXISTS messaging_outbox_campaign on public.messaging_outbox(campaign_id);

CREATE TABLE IF NOT EXISTS public.messaging_worker_health (
  id boolean primary key default true check (id),
  last_started_at timestamptz not null default now()
);
alter table public.messaging_worker_health enable row level security;
revoke all on public.messaging_worker_health from anon, authenticated;
grant select on public.messaging_worker_health to authenticated;
grant all on public.messaging_worker_health to service_role;
DROP POLICY IF EXISTS "Member administrators read worker health" ON public.messaging_worker_health;
create policy "Member administrators read worker health" on public.messaging_worker_health for select to authenticated using (public.is_admin());

alter table public.messaging_contacts enable row level security;
alter table public.messaging_suppressions enable row level security;
alter table public.messaging_campaigns enable row level security;
alter table public.messaging_outbox enable row level security;
revoke all on public.messaging_contacts, public.messaging_suppressions, public.messaging_campaigns, public.messaging_outbox from anon, authenticated;
grant select (id,full_name,email,phone,zone,channels,consent_source,created_at,updated_at) on public.messaging_contacts to authenticated;
grant select on public.messaging_campaigns, public.messaging_outbox, public.messaging_suppressions to authenticated;
grant insert (title,subject,body,channels,zone,whatsapp_template_id,whatsapp_variables,scheduled_at) on public.messaging_campaigns to authenticated;
DROP POLICY IF EXISTS "Member administrators read publicity contacts" ON public.messaging_contacts;
create policy "Member administrators read publicity contacts" on public.messaging_contacts for select to authenticated using (public.is_admin());
DROP POLICY IF EXISTS "Member administrators read publicity campaigns" ON public.messaging_campaigns;
create policy "Member administrators read publicity campaigns" on public.messaging_campaigns for select to authenticated using (public.is_admin());
DROP POLICY IF EXISTS "Member administrators draft publicity campaigns" ON public.messaging_campaigns;
create policy "Member administrators draft publicity campaigns" on public.messaging_campaigns for insert to authenticated with check (public.is_admin() and status = 'draft' and created_by = auth.uid());
DROP POLICY IF EXISTS "Member administrators read sending results" ON public.messaging_outbox;
create policy "Member administrators read sending results" on public.messaging_outbox for select to authenticated using (public.is_admin());
DROP POLICY IF EXISTS "Member administrators read publicity opt outs" ON public.messaging_suppressions;
create policy "Member administrators read publicity opt outs" on public.messaging_suppressions for select to authenticated using (public.is_admin());
grant all on public.messaging_contacts, public.messaging_suppressions, public.messaging_campaigns, public.messaging_outbox to service_role;

CREATE OR REPLACE FUNCTION public.messaging_import_contacts(rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Admin required' using errcode = '42501'; end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 500 then raise exception 'Maximum 500 contacts per import'; end if;
  insert into public.messaging_contacts(contact_key,full_name,email,phone,zone,channels,consent_source)
  select distinct on (coalesce(nullif(lower(trim(x.email)),''), nullif(x.phone,'')))
    coalesce(nullif(lower(trim(x.email)),''), x.phone), trim(x.full_name), nullif(lower(trim(x.email)),''),
    nullif(x.phone,''), coalesce(x.zone,''), x.channels, x.consent_source
  from jsonb_to_recordset(rows) as x(full_name text,email text,phone text,zone text,channels text[],consent_source text)
  on conflict (contact_key) do update set full_name=excluded.full_name, email=excluded.email,
    phone=excluded.phone, zone=excluded.zone, channels=excluded.channels,
    consent_source=excluded.consent_source, updated_at=now();
  -- Suppressions live separately: reimporting cannot undo an unsubscribe.
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.messaging_import_contacts(jsonb) from public;
grant execute on function public.messaging_import_contacts(jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.messaging_launch_campaign(campaign uuid, expected_count integer)
returns integer language plpgsql security definer set search_path = public as $$
declare c public.messaging_campaigns; n integer;
begin
  if not public.is_admin() then raise exception 'Admin required' using errcode = '42501'; end if;
  select * into c from public.messaging_campaigns where id = campaign for update;
  if not found or c.status <> 'draft' then raise exception 'Campaign is not a draft'; end if;
  if 'whatsapp' = any(c.channels) and c.whatsapp_template_id = '' then raise exception 'WhatsApp template required'; end if;
  insert into public.messaging_outbox(campaign_id,contact_id,full_name,zone,channel,destination,available_at)
  select distinct on (ch, dest) c.id, t.id, t.full_name, t.zone, ch, dest, c.scheduled_at
  from public.messaging_contacts t cross join unnest(c.channels) ch
  cross join lateral (select case when ch='email' then t.email else t.phone end as dest) d
  where (c.zone = '' or lower(t.zone)=lower(c.zone)) and ch = any(t.channels) and dest is not null
    and not exists(select 1 from public.messaging_suppressions s where s.channel=ch and s.destination=dest)
  order by ch, dest, t.updated_at desc;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'No eligible recipients. Import contacts and enable the selected channels first.'; end if;
  if n <> expected_count then raise exception 'The audience changed. Review the recipient count again before scheduling.'; end if;
  update public.messaging_campaigns set status='scheduled' where id=c.id;
  return n;
end $$;
revoke all on function public.messaging_launch_campaign(uuid,integer) from public;
grant execute on function public.messaging_launch_campaign(uuid,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.messaging_audience(campaign uuid)
returns table(channel text, recipients bigint) language sql stable security invoker set search_path=public as $$
  select ch, count(distinct dest)
  from public.messaging_campaigns c cross join public.messaging_contacts t
  cross join unnest(c.channels) ch
  cross join lateral (select case when ch='email' then t.email else t.phone end as dest) d
  where c.id=campaign and (c.zone='' or lower(t.zone)=lower(c.zone)) and ch=any(t.channels) and dest is not null
    and not exists(select 1 from public.messaging_suppressions s where s.channel=ch and s.destination=dest)
  group by ch;
$$;
revoke all on function public.messaging_audience(uuid) from public;
grant execute on function public.messaging_audience(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.messaging_cancel_campaign(campaign uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin required' using errcode = '42501'; end if;
  perform 1 from public.messaging_campaigns where id=campaign for update;
  update public.messaging_campaigns set status='cancelled' where id=campaign and status in ('draft','scheduled');
  update public.messaging_outbox set status='cancelled',updated_at=now() where campaign_id=campaign and status='pending';
end $$;
revoke all on function public.messaging_cancel_campaign(uuid) from public;
grant execute on function public.messaging_cancel_campaign(uuid) to authenticated;

-- Only the server worker may claim a send. SKIP LOCKED prevents overlapping jobs
-- from sending the same queue record. Interrupted/uncertain sends require review.
CREATE OR REPLACE FUNCTION public.messaging_claim_one()
returns setof public.messaging_outbox language plpgsql security definer set search_path = public as $$
begin
  update public.messaging_outbox set status='review',error='Worker interrupted; check provider before resending.',updated_at=now()
    where status='sending' and last_attempt_at < now()-interval '10 minutes';
  update public.messaging_outbox o set status='suppressed',updated_at=now()
    where o.status='pending' and exists(select 1 from public.messaging_suppressions s where s.channel=o.channel and s.destination=o.destination);
  return query
    update public.messaging_outbox o set status='sending',attempts=o.attempts+1,last_attempt_at=now(),updated_at=now()
    where o.id=(select q.id from public.messaging_outbox q join public.messaging_campaigns c on c.id=q.campaign_id
      where q.status='pending' and q.available_at<=now() and c.status='scheduled'
      order by q.available_at,q.id limit 1 for update of q skip locked) returning o.*;
end $$;
revoke all on function public.messaging_claim_one() from public, anon, authenticated;
grant execute on function public.messaging_claim_one() to service_role;

CREATE OR REPLACE FUNCTION public.messaging_overview()
returns jsonb language sql stable security invoker set search_path=public as $$
  select jsonb_build_object(
    'contacts',(select count(id) from public.messaging_contacts),
    'zones',coalesce((select jsonb_agg(zone order by zone) from (select distinct zone from public.messaging_contacts where zone <> '') z),'[]'::jsonb),
    'worker_last_seen',(select last_started_at from public.messaging_worker_health where id),
    'campaigns',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select c.*,coalesce((select jsonb_object_agg(status,n) from (
        select status,count(*) as n from public.messaging_outbox o where o.campaign_id=c.id group by status
      ) counts),'{}'::jsonb) as counts from public.messaging_campaigns c order by c.created_at desc limit 50
    ) x),'[]'::jsonb));
$$;
revoke all on function public.messaging_overview() from public;
grant execute on function public.messaging_overview() to authenticated;

CREATE OR REPLACE FUNCTION public.messaging_finish_campaigns()
returns void language sql security definer set search_path=public as $$
  update public.messaging_campaigns c set status='completed' where c.status='scheduled'
    and not exists(select 1 from public.messaging_outbox o where o.campaign_id=c.id and o.status in ('pending','sending'));
$$;
revoke all on function public.messaging_finish_campaigns() from public, anon, authenticated;
grant execute on function public.messaging_finish_campaigns() to service_role;

CREATE OR REPLACE FUNCTION public.messaging_unsubscribe(token uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare c public.messaging_contacts;
begin
  select * into c from public.messaging_contacts where unsubscribe_token=token;
  if not found then return false; end if;
  insert into public.messaging_suppressions(channel,destination)
    select ch,case when ch='email' then c.email else c.phone end from unnest(array['email','sms','whatsapp']) ch
    where case when ch='email' then c.email else c.phone end is not null
    on conflict do nothing;
  update public.messaging_contacts set channels='{}',updated_at=now() where id=c.id;
  return true;
end $$;
revoke all on function public.messaging_unsubscribe(uuid) from public, anon, authenticated;
grant execute on function public.messaging_unsubscribe(uuid) to service_role;
