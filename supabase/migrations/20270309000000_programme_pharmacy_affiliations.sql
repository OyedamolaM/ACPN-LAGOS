-- A scheme or programme may apply to a member generally or to one pharmacy.
alter table public.member_programme_affiliations
  add column if not exists pharmacy_id uuid references public.member_pharmacies(id) on delete restrict;
create index if not exists member_programmes_pharmacy on public.member_programme_affiliations(pharmacy_id,category,scheme_name);

grant insert(user_id,pharmacy_id,category,registered,scheme_name,programme_name,programme_id,start_date,end_date,status)
  on public.member_programme_affiliations to authenticated;
grant update(pharmacy_id,category,registered,scheme_name,programme_name,programme_id,start_date,end_date,status)
  on public.member_programme_affiliations to authenticated;

drop policy if exists "Members add their own programme records" on public.member_programme_affiliations;
DROP POLICY IF EXISTS "Members add their own programme records" ON public.member_programme_affiliations;
create policy "Members add their own programme records"
  on public.member_programme_affiliations for insert to authenticated
  with check (user_id=auth.uid() and (pharmacy_id is null or exists(
    select 1 from public.member_pharmacies b where b.id=pharmacy_id and b.owner_user_id=auth.uid()
  )));
drop policy if exists "Members edit own programme details and admins manage all" on public.member_programme_affiliations;
DROP POLICY IF EXISTS "Members edit own programme details and admins manage all" ON public.member_programme_affiliations;
create policy "Members edit own programme details and admins manage all"
  on public.member_programme_affiliations for update to authenticated
  using (user_id=auth.uid() or public.is_admin())
  with check (public.is_admin() or (user_id=auth.uid() and (pharmacy_id is null or exists(
    select 1 from public.member_pharmacies b where b.id=pharmacy_id and b.owner_user_id=auth.uid()
  ))));

create or replace function public.reset_member_programme_verification()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid()=old.user_id and (
    new.pharmacy_id is distinct from old.pharmacy_id or new.category is distinct from old.category or
    new.registered is distinct from old.registered or new.scheme_name is distinct from old.scheme_name or
    new.programme_name is distinct from old.programme_name or new.programme_id is distinct from old.programme_id or
    new.start_date is distinct from old.start_date or new.end_date is distinct from old.end_date or
    new.status is distinct from old.status
  ) then
    new.verified:=false; new.verification_status:='pending'; new.verified_by:=null; new.verified_at:=null; new.verification_note:='';
    insert into public.member_programme_review_events(programme_id,actor_id,action,note)
      values(old.id,auth.uid(),'member_updated','Member changed programme details; administrator verification cleared.');
  end if;
  new.updated_at:=now();
  return new;
end $$;

drop function public.admin_member_programme_report(text,text,text,text,text,text,text,text,integer,integer);
CREATE OR REPLACE FUNCTION public.admin_member_programme_report(
  category_filter text default '', scheme_filter text default '', programme_filter text default '',
  zone_filter text default '', lga_filter text default '', lcda_filter text default '',
  status_filter text default '', verified_filter text default '', page_size integer default 100, page_offset integer default 0
)
returns table(
  id uuid,user_id uuid,member_name text,pcn_number text,premise_name text,category text,registered boolean,
  scheme_name text,programme_name text,programme_id text,start_date date,end_date date,status text,
  verified boolean,verification_status text,verification_note text,zone text,lga text,lcda text,
  pharmacy_id uuid,pharmacy_name text
) language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  return query
  select a.id,a.user_id,trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,''))),
    p.pcn_number,coalesce(b.premise_name,p.premise_name),a.category,a.registered,a.scheme_name,a.programme_name,a.programme_id,
    a.start_date,a.end_date,a.status,a.verified,a.verification_status,a.verification_note,
    coalesce(b.zone,p.zone),coalesce(b.lga,p.lga),coalesce(b.lcda,p.lcda),a.pharmacy_id,coalesce(b.premise_name,'')
  from public.member_programme_affiliations a join public.member_profiles p on p.user_id=a.user_id
  left join public.member_pharmacies b on b.id=a.pharmacy_id
  where (coalesce(category_filter,'')='' or a.category=category_filter)
    and (coalesce(scheme_filter,'')='' or lower(a.scheme_name) like '%'||lower(trim(scheme_filter))||'%')
    and (coalesce(programme_filter,'')='' or lower(a.programme_name) like '%'||lower(trim(programme_filter))||'%')
    and (coalesce(zone_filter,'')='' or lower(coalesce(b.zone,p.zone))=lower(trim(zone_filter)))
    and (coalesce(lga_filter,'')='' or lower(coalesce(b.lga,p.lga))=lower(trim(lga_filter)))
    and (coalesce(lcda_filter,'')='' or lower(coalesce(b.lcda,p.lcda))=lower(trim(lcda_filter)))
    and (coalesce(status_filter,'')='' or a.status=status_filter)
    and (coalesce(verified_filter,'')='' or a.verified=(verified_filter='true'))
  order by p.surname,p.first_name,a.category,a.scheme_name,a.programme_name,a.id
  limit greatest(1,least(coalesce(page_size,100),500)) offset greatest(coalesce(page_offset,0),0);
end $$;
revoke all on function public.admin_member_programme_report(text,text,text,text,text,text,text,text,integer,integer) from public,anon;
grant execute on function public.admin_member_programme_report(text,text,text,text,text,text,text,text,integer,integer) to authenticated;
