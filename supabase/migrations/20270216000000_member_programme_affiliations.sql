-- A member can belong to several government or NGO programmes.
CREATE TABLE IF NOT EXISTS public.member_programme_affiliations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.member_profiles(user_id) on delete cascade,
  category text not null check (category in ('government','ngo')),
  registered boolean not null default true,
  scheme_name text not null default '' check (char_length(scheme_name)<=150),
  programme_name text not null default '' check (char_length(programme_name)<=150),
  programme_id text not null default '' check (char_length(programme_id)<=150),
  start_date date,
  end_date date,
  status text not null default 'active' check (status in ('active','inactive','completed')),
  verified boolean not null default false,
  verification_status text not null default 'pending' check (verification_status in ('pending','verified','rejected')),
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  verification_note text not null default '' check (char_length(verification_note)<=800),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date>=start_date),
  check (not registered or char_length(trim(scheme_name))>0),
  check (verified=(verification_status='verified'))
);
CREATE INDEX IF NOT EXISTS member_programmes_owner on public.member_programme_affiliations(user_id,category,scheme_name);
CREATE INDEX IF NOT EXISTS member_programmes_report on public.member_programme_affiliations(category,scheme_name,programme_name,status,verified);
alter table public.member_programme_affiliations enable row level security;
revoke all on public.member_programme_affiliations from public,anon,authenticated;
grant select on public.member_programme_affiliations to authenticated;
grant insert(user_id,category,registered,scheme_name,programme_name,programme_id,start_date,end_date,status)
  on public.member_programme_affiliations to authenticated;
grant update(category,registered,scheme_name,programme_name,programme_id,start_date,end_date,status)
  on public.member_programme_affiliations to authenticated;
DROP POLICY IF EXISTS "Members read their programme records and admins read all" ON public.member_programme_affiliations;
create policy "Members read their programme records and admins read all"
  on public.member_programme_affiliations for select to authenticated
  using (user_id=auth.uid() or public.is_admin());
DROP POLICY IF EXISTS "Members add their own programme records" ON public.member_programme_affiliations;
create policy "Members add their own programme records"
  on public.member_programme_affiliations for insert to authenticated
  with check (user_id=auth.uid() and exists(select 1 from public.member_profiles p where p.user_id=auth.uid()));
DROP POLICY IF EXISTS "Members edit own programme details and admins manage all" ON public.member_programme_affiliations;
create policy "Members edit own programme details and admins manage all"
  on public.member_programme_affiliations for update to authenticated
  using (user_id=auth.uid() or public.is_admin())
  with check (user_id=auth.uid() or public.is_admin());
grant all on public.member_programme_affiliations to service_role;

CREATE TABLE IF NOT EXISTS public.member_programme_review_events (
  id bigint generated always as identity primary key,
  programme_id uuid not null references public.member_programme_affiliations(id) on delete restrict,
  actor_id uuid not null references auth.users(id),
  action text not null check (action in ('verified','rejected','member_updated')),
  note text not null default '' check (char_length(note)<=800),
  created_at timestamptz not null default now()
);
alter table public.member_programme_review_events enable row level security;
revoke all on public.member_programme_review_events from public,anon,authenticated;
grant select on public.member_programme_review_events to authenticated;
DROP POLICY IF EXISTS "Admins read programme review history" ON public.member_programme_review_events;
create policy "Admins read programme review history" on public.member_programme_review_events
  for select to authenticated using (public.is_admin());
grant all on public.member_programme_review_events to service_role;

create or replace function public.reset_member_programme_verification()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid()=old.user_id and (
    new.category is distinct from old.category or new.registered is distinct from old.registered or
    new.scheme_name is distinct from old.scheme_name or new.programme_name is distinct from old.programme_name or
    new.programme_id is distinct from old.programme_id or new.start_date is distinct from old.start_date or
    new.end_date is distinct from old.end_date or new.status is distinct from old.status
  ) then
    new.verified:=false; new.verification_status:='pending'; new.verified_by:=null; new.verified_at:=null; new.verification_note:='';
    insert into public.member_programme_review_events(programme_id,actor_id,action,note)
      values(old.id,auth.uid(),'member_updated','Member changed programme details; administrator verification cleared.');
  end if;
  new.updated_at:=now();
  return new;
end $$;
revoke all on function public.reset_member_programme_verification() from public,anon,authenticated;
DROP TRIGGER IF EXISTS reset_member_programme_verification_before_update ON public.member_programme_affiliations;
create trigger reset_member_programme_verification_before_update before update on public.member_programme_affiliations
  for each row execute function public.reset_member_programme_verification();

create or replace function public.review_member_programme(target_id uuid, approved boolean, note text default '')
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_programme_affiliations;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if char_length(coalesce(note,''))>800 then raise exception 'Review note is too long'; end if;
  select * into p from public.member_programme_affiliations where id=target_id for update;
  if not found then raise exception 'Programme record not found'; end if;
  update public.member_programme_affiliations set verified=approved,
    verification_status=case when approved then 'verified' else 'rejected' end,
    verified_by=auth.uid(),verified_at=now(),verification_note=trim(coalesce(note,'')) where id=target_id;
  insert into public.member_programme_review_events(programme_id,actor_id,action,note)
    values(target_id,auth.uid(),case when approved then 'verified' else 'rejected' end,trim(coalesce(note,''))) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.review_member_programme(uuid,boolean,text) from public,anon;
grant execute on function public.review_member_programme(uuid,boolean,text) to authenticated;

create or replace function public.admin_member_programme_report(
  category_filter text default '', scheme_filter text default '', programme_filter text default '',
  zone_filter text default '', lga_filter text default '', lcda_filter text default '',
  status_filter text default '', verified_filter text default '', page_size integer default 100, page_offset integer default 0
)
returns table(
  id uuid,user_id uuid,member_name text,pcn_number text,premise_name text,category text,registered boolean,
  scheme_name text,programme_name text,programme_id text,start_date date,end_date date,status text,
  verified boolean,verification_status text,verification_note text,zone text,lga text,lcda text
) language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  return query
  select a.id,a.user_id,trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,''))),
    p.pcn_number,p.premise_name,a.category,a.registered,a.scheme_name,a.programme_name,a.programme_id,
    a.start_date,a.end_date,a.status,a.verified,a.verification_status,a.verification_note,p.zone,p.lga,p.lcda
  from public.member_programme_affiliations a join public.member_profiles p on p.user_id=a.user_id
  where (coalesce(category_filter,'')='' or a.category=category_filter)
    and (coalesce(scheme_filter,'')='' or lower(a.scheme_name) like '%'||lower(trim(scheme_filter))||'%')
    and (coalesce(programme_filter,'')='' or lower(a.programme_name) like '%'||lower(trim(programme_filter))||'%')
    and (coalesce(zone_filter,'')='' or lower(p.zone)=lower(trim(zone_filter)))
    and (coalesce(lga_filter,'')='' or lower(p.lga)=lower(trim(lga_filter)))
    and (coalesce(lcda_filter,'')='' or lower(p.lcda)=lower(trim(lcda_filter)))
    and (coalesce(status_filter,'')='' or a.status=status_filter)
    and (coalesce(verified_filter,'')='' or a.verified=(verified_filter='true'))
  order by p.surname,p.first_name,a.category,a.scheme_name,a.programme_name,a.id
  limit greatest(1,least(coalesce(page_size,100),500)) offset greatest(coalesce(page_offset,0),0);
end $$;
revoke all on function public.admin_member_programme_report(text,text,text,text,text,text,text,text,integer,integer) from public,anon;
grant execute on function public.admin_member_programme_report(text,text,text,text,text,text,text,text,integer,integer) to authenticated;
