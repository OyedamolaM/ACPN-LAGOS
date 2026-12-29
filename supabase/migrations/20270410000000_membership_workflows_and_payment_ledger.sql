-- Additive workflow completion. Existing approved memberships keep their approvals.
-- Imported Paid flags become individual ledger entries, never invented gateway payments.
CREATE TABLE IF NOT EXISTS public.portal_activity (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id), table_name text not null, record_id text not null,
  action text not null, before_record jsonb, after_record jsonb, created_at timestamptz not null default now()
);
alter table public.portal_activity enable row level security;
revoke all on public.portal_activity from public,anon,authenticated;
grant select on public.portal_activity to authenticated;
DROP POLICY IF EXISTS "Administrators read activity" ON public.portal_activity;
create policy "Administrators read activity" on public.portal_activity for select to authenticated using(public.is_admin());
CREATE INDEX IF NOT EXISTS portal_activity_time on public.portal_activity(created_at desc,id desc);
CREATE OR REPLACE FUNCTION public.capture_portal_activity() returns trigger language plpgsql security definer set search_path=public as $$
declare before_row jsonb; after_row jsonb;
begin
  if tg_op<>'INSERT' then before_row:=to_jsonb(old); end if;
  if tg_op<>'DELETE' then after_row:=to_jsonb(new); end if;
  if tg_op='UPDATE' and before_row=after_row then return new; end if;
  insert into portal_activity(actor_id,table_name,record_id,action,before_record,after_record)
    values(auth.uid(),tg_table_name,coalesce(after_row->>'id',after_row->>'user_id',after_row->>'pcn_number',after_row->>'record_key',before_row->>'id',before_row->>'user_id',before_row->>'pcn_number','record'),lower(tg_op),before_row,after_row) ON CONFLICT DO NOTHING;
  if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function public.capture_portal_activity() from public,anon,authenticated;

CREATE TABLE IF NOT EXISTS public.member_signup_approvals (
  user_id uuid not null references public.member_profiles(user_id) on delete cascade,
  stage text not null check(stage in ('profile','zone')),
  status text not null default 'pending' check(status in ('pending','approved','needs_changes','rejected')),
  note text not null default '' check(length(note)<=800), reviewer_id uuid references auth.users(id),
  reviewed_at timestamptz, primary key(user_id,stage)
);
alter table public.member_signup_approvals enable row level security;
revoke all on public.member_signup_approvals from public,anon,authenticated;
grant select on public.member_signup_approvals to authenticated;
DROP POLICY IF EXISTS "Members and reviewers see approval status" ON public.member_signup_approvals;
create policy "Members and reviewers see approval status" on public.member_signup_approvals for select to authenticated
  using(user_id=auth.uid() or public.is_admin() or exists(select 1 from member_profiles p where p.user_id=member_signup_approvals.user_id and public.can_manage_dues_zone(p.zone)));
insert into member_signup_approvals(user_id,stage,status,note,reviewer_id,reviewed_at)
  select p.user_id,s.stage,'approved','Existing approved membership',p.reviewed_by,p.reviewed_at
  from member_profiles p cross join (values('profile'),('zone'))s(stage) where p.profile_status='active';

CREATE OR REPLACE FUNCTION public.enforce_signup_approvals() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.profile_status='active' and (tg_op='INSERT' or old.profile_status<>'active') and
    (select count(*) from member_signup_approvals where user_id=new.user_id and status='approved')<>2 then
    new.profile_status:='pending_review';
  end if;
  return new;
end $$;
revoke all on function public.enforce_signup_approvals() from public,anon,authenticated;
DROP TRIGGER IF EXISTS enforce_signup_approvals ON public.member_profiles;
create trigger enforce_signup_approvals before insert or update of profile_status on public.member_profiles for each row execute function public.enforce_signup_approvals();

CREATE OR REPLACE FUNCTION public.review_signup_stage(target_user uuid, review_stage text, decision text, review_note text default '', pcn_checked boolean default false)
returns text language plpgsql security definer set search_path=public as $$
declare p member_profiles; result text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if review_stage not in ('profile','zone') or decision not in ('approved','needs_changes','rejected') or length(review_note)>800 then raise exception 'Invalid review'; end if;
  select * into p from member_profiles where user_id=target_user for update;
  if not found or p.profile_status not in ('pending_review','needs_changes','active') then raise exception 'This application is not ready for review'; end if;
  if review_stage='profile' and not is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if review_stage='zone' and not can_manage_dues_zone(p.zone) then raise exception 'Assigned zonal executive required' using errcode='42501'; end if;
  if review_stage='zone' and is_admin() and not exists(select 1 from member_zone_leaders z where z.user_id=auth.uid() and z.active and lower(z.zone)=lower(p.zone)) and trim(review_note)='' then raise exception 'Add a note for the administrator zonal override'; end if;
  if review_stage='profile' and decision='approved' and not pcn_checked then raise exception 'Confirm the PCN check'; end if;
  insert into member_signup_approvals(user_id,stage,status,note,reviewer_id,reviewed_at)
    values(target_user,review_stage,decision,trim(review_note),auth.uid(),now())
    on conflict(user_id,stage) do update set status=excluded.status,note=excluded.note,reviewer_id=excluded.reviewer_id,reviewed_at=excluded.reviewed_at;
  result:=case when decision in ('needs_changes','rejected') then decision
    when (select count(*) from member_signup_approvals where user_id=target_user and status='approved')=2 then 'active' else 'pending_review' end;
  update member_profiles set profile_status=result,review_message=trim(review_note),reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now(),
    pcn_verification_status=case when review_stage='profile' and decision='approved' then 'matched' else pcn_verification_status end where user_id=target_user;
  insert into member_profile_reviews(user_id,reviewer_id,previous_status,new_status,pcn_verification_status,note)
    values(target_user,auth.uid(),p.profile_status,result,p.pcn_verification_status,review_stage||': '||trim(review_note)) ON CONFLICT DO NOTHING;
  return result;
end $$;
revoke all on function public.review_signup_stage(uuid,text,text,text,boolean) from public,anon;
grant execute on function public.review_signup_stage(uuid,text,text,text,boolean) to authenticated;

create or replace function public.review_member_profile(target_user uuid, decision text, note text default '', pcn_checked boolean default false)
returns text language plpgsql security definer set search_path=public as $$
declare previous member_profiles;
begin
  if not is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if decision='active' then return review_signup_stage(target_user,'profile','approved',note,pcn_checked); end if;
  if decision not in ('needs_changes','rejected','suspended') or length(note)>800 then raise exception 'Invalid review'; end if;
  if decision='suspended' and trim(note)='' then raise exception 'Give the suspension reason'; end if;
  select * into previous from member_profiles where user_id=target_user for update;
  if not found then raise exception 'Member not found'; end if;
  update member_profiles set profile_status=decision,review_message=trim(note),reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where user_id=target_user;
  if decision<>'suspended' then
    insert into member_signup_approvals(user_id,stage,status,note,reviewer_id,reviewed_at) values(target_user,'profile',decision,note,auth.uid(),now())
      on conflict(user_id,stage) do update set status=excluded.status,note=excluded.note,reviewer_id=excluded.reviewer_id,reviewed_at=excluded.reviewed_at;
  end if;
  insert into member_profile_reviews(user_id,reviewer_id,previous_status,new_status,pcn_verification_status,note)
    values(target_user,auth.uid(),previous.profile_status,decision,previous.pcn_verification_status,note) ON CONFLICT DO NOTHING;
  return decision;
end $$;

CREATE OR REPLACE FUNCTION public.signup_review_queue()
returns table(user_id uuid,member_name text,email text,pcn text,zone text,profile_status text,profile_review text,zone_review text)
language sql stable security definer set search_path=public as $$
  select p.user_id,trim(concat_ws(' ',p.first_name,p.middle_names,p.surname)),p.account_email,p.pcn_number,p.zone,p.profile_status,
    coalesce(a.status,'pending'),coalesce(z.status,'pending') from member_profiles p
    left join member_signup_approvals a on a.user_id=p.user_id and a.stage='profile'
    left join member_signup_approvals z on z.user_id=p.user_id and z.stage='zone'
  where p.profile_status in ('pending_review','needs_changes') and (is_admin() or can_manage_dues_zone(p.zone))
  order by p.submitted_at nulls last,p.user_id limit 200
$$;
revoke all on function public.signup_review_queue() from public,anon;
grant execute on function public.signup_review_queue() to authenticated;

CREATE TABLE IF NOT EXISTS public.member_payment_ledger (
  id uuid primary key default gen_random_uuid(), registry_key text references public.member_registry_2026(pcn_number),
  user_id uuid references auth.users(id), pharmacy_id uuid references public.member_pharmacies(id),
  member_name text not null, branch_name text not null default '', zone text not null default '',
  membership_year smallint not null check(membership_year between 2026 and 2100),
  levy text not null check(levy in ('state','building','national','zonal','other')),
  source text not null check(source in ('imported','manual_transfer','pos')),
  import_key text unique, external_reference text, amount_kobo bigint check(amount_kobo>0),
  penalty_kobo integer not null default 0 check(penalty_kobo=0), gateway_charge_kobo integer not null default 0 check(gateway_charge_kobo=0),
  paid_on date, recorded_by uuid references auth.users(id), note text not null default '', created_at timestamptz not null default now()
);
CREATE unique INDEX IF NOT EXISTS ledger_manual_reference on public.member_payment_ledger(source,external_reference) where external_reference is not null;
CREATE INDEX IF NOT EXISTS ledger_branch_year on public.member_payment_ledger(pharmacy_id,membership_year);
alter table public.member_payment_ledger enable row level security;
revoke all on public.member_payment_ledger from public,anon,authenticated;
grant select on public.member_payment_ledger to authenticated;
DROP POLICY IF EXISTS "Owners and dues staff read ledger" ON public.member_payment_ledger;
create policy "Owners and dues staff read ledger" on public.member_payment_ledger for select to authenticated using(
  user_id=auth.uid() or can_manage_dues_zone(zone) or exists(select 1 from member_registry_2026 r where r.pcn_number=registry_key and r.claimed_user_id=auth.uid()));

CREATE OR REPLACE FUNCTION public.sync_imported_levy_payments() returns trigger language plpgsql security definer set search_path=public as $$
declare item record; r member_registry_2026;
begin
  select * into r from member_registry_2026 where pcn_number=new.pcn_number;
  for item in select * from (values('state',new.state_paid),('building',new.building_levy_paid),('national',new.national_paid))v(levy,paid) loop
    if item.paid then
      insert into member_payment_ledger(registry_key,user_id,member_name,branch_name,zone,membership_year,levy,source,import_key,paid_on,recorded_by,note)
        values(r.pcn_number,r.claimed_user_id,new.full_name,new.premise_name,coalesce(r.zone,''),new.membership_year,item.levy,'imported',new.record_key||':'||new.membership_year||':'||item.levy,
          null,new.imported_by,'Imported Paid flag; amount and exact payment date not supplied by workbook')
        on conflict(import_key) do nothing;
    end if;
  end loop;
  return new;
end $$;
revoke all on function public.sync_imported_levy_payments() from public,anon,authenticated;
DROP TRIGGER IF EXISTS sync_imported_levy_payments ON public.member_roster_levies;
create trigger sync_imported_levy_payments after insert or update on public.member_roster_levies for each row execute function public.sync_imported_levy_payments();
-- Backfill is idempotent and creates no auth accounts or guessed pharmacy matches.
update public.member_roster_levies set updated_at=updated_at;

CREATE OR REPLACE FUNCTION public.admin_record_member_payment(registry text,branch uuid,paid_year int,levy_kind text,method text,amount bigint,reference text,paid_date date,payment_note text default '')
returns uuid language plpgsql security definer set search_path=public as $$
declare r member_registry_2026; p member_pharmacies; made uuid;
begin
  if not is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  select * into r from member_registry_2026 where pcn_number=registry;
  if not found then raise exception 'Choose an imported or manually added member'; end if;
  if method not in ('manual_transfer','pos') or amount<=0 or length(trim(reference))=0 or paid_date>current_date then raise exception 'Check payment method, amount, reference and date'; end if;
  if branch is not null then
    select * into p from member_pharmacies where id=branch for update;
    if not found or r.claimed_user_id is null or p.owner_user_id<>r.claimed_user_id then raise exception 'The branch must belong to this member'; end if;
  end if;
  insert into member_payment_ledger(registry_key,user_id,pharmacy_id,member_name,branch_name,zone,membership_year,levy,source,external_reference,amount_kobo,paid_on,recorded_by,note)
    values(registry,r.claimed_user_id,branch,r.full_name,coalesce(p.premise_name,r.premise_name),coalesce(p.zone,r.zone),paid_year,levy_kind,method,trim(reference),amount,paid_date,auth.uid(),payment_note) returning id into made;
  return made;
end $$;
CREATE OR REPLACE FUNCTION public.admin_link_ledger_branch(payment uuid,branch uuid) returns void language plpgsql security definer set search_path=public as $$
declare l member_payment_ledger; p member_pharmacies; owner_id uuid;
begin
  if not is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  select * into l from member_payment_ledger where id=payment for update;
  if not found or l.pharmacy_id is not null then raise exception 'Choose an unassigned payment'; end if;
  select coalesce(l.user_id,r.claimed_user_id) into owner_id from member_registry_2026 r where r.pcn_number=l.registry_key;
  select * into p from member_pharmacies where id=branch for update;
  if not found or owner_id is null or p.owner_user_id<>owner_id then raise exception 'The branch must belong to the member linked to this payment'; end if;
  update member_payment_ledger set pharmacy_id=branch,user_id=owner_id,branch_name=p.premise_name,zone=p.zone where id=payment;
end $$;
revoke all on function public.admin_record_member_payment(text,uuid,int,text,text,bigint,text,date,text),public.admin_link_ledger_branch(uuid,uuid) from public,anon;
grant execute on function public.admin_record_member_payment(text,uuid,int,text,text,bigint,text,date,text),public.admin_link_ledger_branch(uuid,uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_save_roster_member(registry text,member_name text,member_email text,member_phone text,member_zone text,pharmacy_name text)
returns text language plpgsql security definer set search_path=public as $$
declare key text:=coalesce(nullif(trim(registry),''),'MANUAL-'||gen_random_uuid()::text);
begin
  if not is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if trim(member_name)='' then raise exception 'Member name is required'; end if;
  insert into member_registry_2026(pcn_number,full_name,email,phone,zone,premise_name) values(key,member_name,lower(trim(member_email)),member_phone,member_zone,pharmacy_name)
    on conflict(pcn_number) do update set full_name=excluded.full_name,email=excluded.email,phone=excluded.phone,zone=excluded.zone,premise_name=excluded.premise_name,updated_at=now();
  return key;
end $$;
revoke all on function public.admin_save_roster_member(text,text,text,text,text,text) from public,anon;
grant execute on function public.admin_save_roster_member(text,text,text,text,text,text) to authenticated;

CREATE TABLE IF NOT EXISTS public.member_service_notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
  event_key text not null unique, subject text not null, body text not null,
  status text not null default 'pending' check(status in ('pending','processing','sent','review')),
  provider_id text,error text,created_at timestamptz not null default now(),sent_at timestamptz
);
alter table public.member_service_notifications enable row level security;
revoke all on public.member_service_notifications from public,anon,authenticated;
grant all on public.member_service_notifications to service_role;
grant select on public.member_service_notifications to authenticated;
DROP POLICY IF EXISTS "Admins see notification delivery" ON public.member_service_notifications;
create policy "Admins see notification delivery" on public.member_service_notifications for select to authenticated using(is_admin());
CREATE OR REPLACE FUNCTION public.notify_superintendent_holder() returns trigger language plpgsql security definer set search_path=public as $$
declare holder superintendent_appointments; branch_name text;
begin
  if new.status<>'pending' then return new; end if;
  select premise_name into branch_name from member_pharmacies where id=new.pharmacy_id;
  for holder in select * from superintendent_appointments where pharmacy_id=new.pharmacy_id and year=new.year and status='approved' and user_id<>new.user_id loop
    insert into member_service_notifications(user_id,event_key,subject,body) values(holder.user_id,'superintendent:'||new.id||':'||holder.user_id,'Superintendent change request',
      'A change has been requested for '||branch_name||' ('||new.year||'). Sign in and review your superintendent positions. Release the position only if you no longer hold it. Otherwise an administrator will review the evidence.') on conflict(event_key) do nothing;
  end loop;
  return new;
end $$;
revoke all on function public.notify_superintendent_holder() from public,anon,authenticated;
DROP TRIGGER IF EXISTS notify_superintendent_holder ON public.superintendent_appointments;
create trigger notify_superintendent_holder after insert on public.superintendent_appointments for each row execute function public.notify_superintendent_holder();
CREATE OR REPLACE FUNCTION public.claim_member_notifications(batch_size int default 10) returns setof public.member_service_notifications language sql security definer set search_path=public as $$
  update member_service_notifications n set status='processing' where id in
    (select id from member_service_notifications where status='pending' order by created_at limit greatest(1,least(batch_size,20)) for update skip locked) returning n.*
$$;
revoke all on function public.claim_member_notifications(int) from public,anon,authenticated;
grant execute on function public.claim_member_notifications(int) to service_role;

-- Only business tables are audited, never auth credentials or session tokens.
do $$ declare target text; begin
  foreach target in array array['member_profiles','member_registry_2026','member_pharmacies','pharmacy_businesses','superintendent_appointments','member_signup_approvals','member_payment_ledger','member_dues_payments','member_levy_payments','member_dues_rate_cards','member_dues_levies','member_zone_leaders','payment_accounts','chapter_announcements','member_events','member_roster_levies'] loop
    if to_regclass('public.'||target) is not null then execute format('DROP TRIGGER IF EXISTS portal_activity_changes ON public.%1$I; create trigger portal_activity_changes after insert or update or delete on public.%1$I for each row execute function public.capture_portal_activity()',target); end if;
  end loop;
end $$;

-- Media galleries preserve the existing cover image for older clients.
alter table public.chapter_announcements ADD COLUMN IF NOT EXISTS images text[] not null default '{}';
ALTER TABLE public.chapter_announcements DROP CONSTRAINT IF EXISTS chapter_announcement_gallery_size;
ALTER TABLE public.chapter_announcements DROP CONSTRAINT IF EXISTS chapter_announcement_gallery_size;
alter table public.chapter_announcements add constraint chapter_announcement_gallery_size check(cardinality(images)<=20);
grant select(images) on public.chapter_announcements to anon,authenticated;
CREATE OR REPLACE FUNCTION public.set_announcement_gallery(target_notice uuid,pictures text[],gallery_author text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if coalesce(cardinality(pictures),0)>20 or exists(select 1 from unnest(pictures)u where u !~ '^https://') then raise exception 'Choose up to 20 uploaded pictures'; end if;
  update chapter_announcements set images=coalesce(pictures,'{}'),image_url=coalesce(pictures[1],''),author_name=left(trim(gallery_author),120)
    where id=target_notice and (is_admin() or (created_by=auth.uid() and exists(select 1 from member_official_roles where user_id=auth.uid() and role='executive' and active)));
  if not found then raise exception 'Publisher permission required' using errcode='42501'; end if;
end $$;
revoke all on function public.set_announcement_gallery(uuid,text[],text) from public,anon;
grant execute on function public.set_announcement_gallery(uuid,text[],text) to authenticated;
CREATE TABLE IF NOT EXISTS public.announcement_comments (
  id uuid primary key default gen_random_uuid(),notice_id uuid not null references public.chapter_announcements(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id),author text not null default '',
  body text not null check(length(trim(body)) between 2 and 1000),created_at timestamptz not null default now()
);
alter table public.announcement_comments enable row level security;
revoke all on public.announcement_comments from public,anon,authenticated;
grant select(id,notice_id,author,body,created_at) on public.announcement_comments to anon,authenticated;
grant insert(notice_id,body),delete on public.announcement_comments to authenticated;
DROP POLICY IF EXISTS "Read published news comments" ON public.announcement_comments;
create policy "Read published news comments" on public.announcement_comments for select using(exists(select 1 from chapter_announcements n where n.id=notice_id and n.status='published' and n.published_at<=now()));
DROP POLICY IF EXISTS "Active members comment on published news" ON public.announcement_comments;
create policy "Active members comment on published news" on public.announcement_comments for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from member_profiles where user_id=auth.uid() and profile_status='active') and exists(select 1 from chapter_announcements n where n.id=notice_id and n.status='published' and n.published_at<=now()));
DROP POLICY IF EXISTS "Authors or admins remove news comments" ON public.announcement_comments;
create policy "Authors or admins remove news comments" on public.announcement_comments for delete to authenticated using(user_id=auth.uid() or is_admin());
DROP TRIGGER IF EXISTS set_news_comment_author ON public.announcement_comments;
create trigger set_news_comment_author before insert on public.announcement_comments for each row execute function public.set_comment_author();
