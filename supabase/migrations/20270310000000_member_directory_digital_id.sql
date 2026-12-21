-- Complete directory filters, administrator verification of profile edits, and
-- opaque QR backed member identification.
alter table public.member_profiles
  add column if not exists digital_id_token uuid not null default gen_random_uuid();
create unique index if not exists member_profiles_digital_id_token
  on public.member_profiles(digital_id_token);

create or replace function public.member_directory_filters()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if auth.uid() is null or (not public.is_admin() and not exists(
    select 1 from public.member_profiles where user_id=auth.uid() and profile_status='active'
  )) then raise exception 'Active member or administrator required' using errcode='42501'; end if;
  select jsonb_build_object(
    'zones',coalesce((select jsonb_agg(zone order by zone) from (select distinct zone from public.member_profiles where profile_status='active' and zone<>'') z),'[]'::jsonb),
    'lgas',coalesce((select jsonb_agg(lga order by lga) from (select distinct lga from public.member_profiles where profile_status='active' and lga<>'') l),'[]'::jsonb),
    'lcdas',coalesce((select jsonb_agg(lcda order by lcda) from (select distinct lcda from public.member_profiles where profile_status='active' and lcda<>'') c),'[]'::jsonb),
    'practice_types',coalesce((select jsonb_agg(practice_type order by practice_type) from (select distinct practice_type from public.member_profiles where profile_status='active' and practice_type<>'') t),'[]'::jsonb)
  ) into result;
  return result;
end $$;

drop function if exists public.search_member_directory(text,text,text,text,integer,integer);
create function public.search_member_directory(
  search_text text default '', zone_filter text default '', lga_filter text default '',
  practice_filter text default '', page_size integer default 25, page_offset integer default 0,
  lcda_filter text default ''
)
returns table(user_id uuid,full_name text,pcn_number text,premise_name text,premise_address text,
  zone text,lga text,lcda text,practice_type text,practice_role text,has_emblem boolean)
language plpgsql stable security definer set search_path=public as $$
declare term text:=lower(trim(coalesce(search_text,'')));
begin
  if auth.uid() is null or (not public.is_admin() and not exists(
    select 1 from public.member_profiles where user_id=auth.uid() and profile_status='active'
  )) then raise exception 'Active member or administrator required' using errcode='42501'; end if;
  return query select p.user_id,trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,''))),
    p.pcn_number,p.premise_name,p.premise_address,p.zone,p.lga,p.lcda,p.practice_type,p.practice_role,p.has_emblem
  from public.member_profiles p where p.profile_status='active'
    and (coalesce(zone_filter,'')='' or lower(p.zone)=lower(trim(zone_filter)))
    and (coalesce(lga_filter,'')='' or lower(p.lga)=lower(trim(lga_filter)))
    and (coalesce(lcda_filter,'')='' or lower(p.lcda)=lower(trim(lcda_filter)))
    and (coalesce(practice_filter,'')='' or p.practice_type=practice_filter)
    and (term='' or strpos(lower(concat_ws(' ',p.first_name,p.middle_names,p.surname,p.pcn_number,p.premise_name,p.premise_address,p.zone,p.lga,p.lcda)),term)>0)
  order by p.surname,p.first_name,p.user_id
  limit greatest(1,least(coalesce(page_size,25),100)) offset greatest(coalesce(page_offset,0),0);
end $$;
revoke all on function public.search_member_directory(text,text,text,text,integer,integer,text) from public,anon;
grant execute on function public.search_member_directory(text,text,text,text,integer,integer,text) to authenticated;

-- Profile detail changes by an active member go through the existing admin review queue.
create or replace function public.submit_my_member_profile()
returns text language plpgsql security definer set search_path=public as $$
declare current_profile public.member_profiles; account_email text; roster_match boolean; roster_pcn_exists boolean; roster_email_missing boolean;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into current_profile from public.member_profiles where user_id=auth.uid() for update;
  if not found then raise exception 'Member profile not found'; end if;
  if current_profile.profile_status not in ('incomplete','needs_changes','active') then raise exception 'This profile cannot be submitted in its current status'; end if;
  if length(trim(current_profile.first_name))=0 or length(trim(current_profile.surname))=0 or length(trim(current_profile.pcn_number))=0 or
     length(trim(current_profile.whatsapp_phone))=0 or length(trim(current_profile.premise_name))=0 or length(trim(current_profile.zone))=0 then
    raise exception 'Complete your name, PCN number, WhatsApp number, premise and zone before submitting';
  end if;
  select lower(email) into account_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if account_email is null then raise exception 'Confirm your account email before submitting your profile'; end if;
  select exists(select 1 from public.member_registry_2026 r where regexp_replace(lower(r.pcn_number),'[^a-z0-9]','','g')=regexp_replace(lower(trim(current_profile.pcn_number)),'[^a-z0-9]','','g') and r.email=account_email),
    exists(select 1 from public.member_registry_2026 r where regexp_replace(lower(r.pcn_number),'[^a-z0-9]','','g')=regexp_replace(lower(trim(current_profile.pcn_number)),'[^a-z0-9]','','g')),
    exists(select 1 from public.member_registry_2026 r where regexp_replace(lower(r.pcn_number),'[^a-z0-9]','','g')=regexp_replace(lower(trim(current_profile.pcn_number)),'[^a-z0-9]','','g') and r.email='')
  into roster_match,roster_pcn_exists,roster_email_missing;
  update public.member_profiles set profile_status='pending_review',
    pcn_verification_status=case when roster_match then 'matched' when roster_pcn_exists and roster_email_missing then 'manual_review' when roster_pcn_exists then 'mismatch' else 'not_found' end,
    review_message='',submitted_at=now(),updated_at=now() where user_id=auth.uid();
  return 'pending_review';
end $$;
revoke all on function public.submit_my_member_profile() from public,anon;
grant execute on function public.submit_my_member_profile() to authenticated;

create or replace function public.member_digital_id()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  select jsonb_build_object('token',digital_id_token,'member_name',trim(concat_ws(' ',nullif(first_name,''),nullif(middle_names,''),nullif(surname,''))),
    'pcn_number',pcn_number,'member_class',member_class,'zone',zone,'practice_type',practice_type,'profile_status',profile_status)
  into result from public.member_profiles where user_id=auth.uid() and profile_status='active';
  if result is null then raise exception 'An active member profile is required' using errcode='42501'; end if;
  return result;
end $$;
revoke all on function public.member_digital_id() from public,anon;
grant execute on function public.member_digital_id() to authenticated;

create or replace function public.verify_member_digital_id(target_token uuid)
returns jsonb language sql stable security definer set search_path=public as $$
  select case when p.user_id is null then null else jsonb_build_object(
    'valid',p.profile_status='active','member_name',trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,''))),
    'pcn_number',p.pcn_number,'member_class',p.member_class,'zone',p.zone,'practice_type',p.practice_type,'status',p.profile_status
  ) end from (select 1) seed left join public.member_profiles p on p.digital_id_token=target_token
$$;
revoke all on function public.verify_member_digital_id(uuid) from public;
grant execute on function public.verify_member_digital_id(uuid) to anon,authenticated;
