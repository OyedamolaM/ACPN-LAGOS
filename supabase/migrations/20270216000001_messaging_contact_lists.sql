CREATE TABLE IF NOT EXISTS public.messaging_contact_lists (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  kind text not null check (kind in ('import','manual')),
  source_file text not null default '' check (length(source_file) <= 200),
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.messaging_contact_lists enable row level security;
revoke all on public.messaging_contact_lists from public, anon, authenticated;
grant select on public.messaging_contact_lists to authenticated;
grant insert (name,kind,source_file,created_by) on public.messaging_contact_lists to authenticated;
DROP POLICY IF EXISTS "Admins view messaging lists" ON public.messaging_contact_lists;
create policy "Admins view messaging lists" on public.messaging_contact_lists
  for select to authenticated using (public.is_admin());
DROP POLICY IF EXISTS "Admins create messaging lists" ON public.messaging_contact_lists;
create policy "Admins create messaging lists" on public.messaging_contact_lists
  for insert to authenticated with check (public.is_admin() and created_by=auth.uid());

alter table public.messaging_contacts ADD COLUMN IF NOT EXISTS list_id uuid references public.messaging_contact_lists(id);
insert into public.messaging_contact_lists(name,kind,source_file)
select 'Existing contacts','import',''
where exists(select 1 from public.messaging_contacts);
update public.messaging_contacts c set list_id=l.id
from public.messaging_contact_lists l where c.list_id is null and l.name='Existing contacts';
alter table public.messaging_contacts alter column list_id set not null;
alter table public.messaging_contacts drop constraint if exists messaging_contacts_contact_key_key;
CREATE unique INDEX IF NOT EXISTS messaging_contacts_list_key on public.messaging_contacts(list_id,contact_key);
grant select (list_id) on public.messaging_contacts to authenticated;

alter table public.messaging_campaigns ADD COLUMN IF NOT EXISTS contact_list_id uuid references public.messaging_contact_lists(id);
grant insert (contact_list_id) on public.messaging_campaigns to authenticated;

create or replace function public.messaging_import_contacts(target_list uuid, rows jsonb)
returns integer language plpgsql security definer set search_path=public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
  if not exists(select 1 from public.messaging_contact_lists where id=target_list) then raise exception 'Contact list not found'; end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 500 then raise exception 'Maximum 500 contacts per import'; end if;
  insert into public.messaging_contacts(list_id,contact_key,full_name,email,phone,zone,channels,consent_source)
  select target_list,coalesce(nullif(lower(trim(x.email)),''),x.phone),trim(x.full_name),nullif(lower(trim(x.email)),''),
    nullif(x.phone,''),coalesce(x.zone,''),x.channels,x.consent_source
  from jsonb_to_recordset(rows) as x(full_name text,email text,phone text,zone text,channels text[],consent_source text)
  on conflict(list_id,contact_key) do update set full_name=excluded.full_name,email=excluded.email,
    phone=excluded.phone,zone=excluded.zone,channels=excluded.channels,consent_source=excluded.consent_source,updated_at=now();
  get diagnostics n=row_count;
  return n;
end $$;
revoke all on function public.messaging_import_contacts(uuid,jsonb) from public,anon;
grant execute on function public.messaging_import_contacts(uuid,jsonb) to authenticated;
revoke all on function public.messaging_import_contacts(jsonb) from public,anon,authenticated;

create or replace function public.messaging_overview()
returns jsonb language sql stable security invoker set search_path=public as $$
  select jsonb_build_object(
    'contacts',(select count(id) from public.messaging_contacts),
    'zones',coalesce((select jsonb_agg(zone order by zone) from (select distinct zone from public.messaging_contacts where zone <> '') z),'[]'::jsonb),
    'lists',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select l.id,l.name,l.kind,l.source_file,l.created_at,count(c.id)::integer as contact_count
      from public.messaging_contact_lists l left join public.messaging_contacts c on c.list_id=l.id
      group by l.id order by l.created_at desc
    ) x),'[]'::jsonb),
    'worker_last_seen',(select last_started_at from public.messaging_worker_health where id),
    'campaigns',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select c.*,coalesce((select jsonb_object_agg(status,n) from (
        select status,count(*) as n from public.messaging_outbox o where o.campaign_id=c.id group by status
      ) counts),'{}'::jsonb) as counts from public.messaging_campaigns c order by c.created_at desc limit 50
    ) x),'[]'::jsonb));
$$;

create or replace function public.messaging_audience(campaign uuid)
returns table(channel text, recipients bigint) language sql stable security invoker set search_path=public as $$
  select ch,count(distinct dest)
  from public.messaging_campaigns c cross join public.messaging_contacts t
  cross join unnest(c.channels) ch
  cross join lateral(select case when ch='email' then t.email else t.phone end as dest) d
  where c.id=campaign and (c.contact_list_id is null or t.list_id=c.contact_list_id)
    and (c.zone='' or lower(t.zone)=lower(c.zone)) and ch=any(t.channels) and dest is not null
    and not exists(select 1 from public.messaging_suppressions s where s.channel=ch and s.destination=dest)
  group by ch;
$$;

create or replace function public.messaging_launch_campaign(campaign uuid, expected_count integer)
returns integer language plpgsql security definer set search_path=public as $$
declare c public.messaging_campaigns; n integer;
begin
  if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
  select * into c from public.messaging_campaigns where id=campaign for update;
  if not found or c.status<>'draft' then raise exception 'Campaign is not a draft'; end if;
  if 'whatsapp'=any(c.channels) and c.whatsapp_template_name='' then raise exception 'WhatsApp template required'; end if;
  insert into public.messaging_outbox(campaign_id,contact_id,full_name,zone,channel,destination,available_at)
  select distinct on(ch,dest) c.id,t.id,t.full_name,t.zone,ch,dest,c.scheduled_at
  from public.messaging_contacts t cross join unnest(c.channels) ch
  cross join lateral(select case when ch='email' then t.email else t.phone end as dest) d
  where (c.contact_list_id is null or t.list_id=c.contact_list_id)
    and (c.zone='' or lower(t.zone)=lower(c.zone)) and ch=any(t.channels) and dest is not null
    and not exists(select 1 from public.messaging_suppressions s where s.channel=ch and s.destination=dest)
  order by ch,dest,t.updated_at desc;
  get diagnostics n=row_count;
  if n=0 then raise exception 'No eligible recipients. Check the contact list, consent and contact details.'; end if;
  if n<>expected_count then raise exception 'The audience changed. Review the recipient count again before scheduling.'; end if;
  update public.messaging_campaigns set status='scheduled' where id=c.id;
  return n;
end $$;
