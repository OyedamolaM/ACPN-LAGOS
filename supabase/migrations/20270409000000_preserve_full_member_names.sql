-- Keep full imported names and copy them into member profiles without truncation.
alter table public.member_registry_2026
  drop constraint if exists member_registry_2026_full_name_check;
ALTER TABLE public.member_registry_2026 DROP CONSTRAINT IF EXISTS member_registry_2026_full_name_check;
ALTER TABLE public.member_registry_2026 DROP CONSTRAINT IF EXISTS member_registry_2026_full_name_check;
alter table public.member_registry_2026
  add constraint member_registry_2026_full_name_check check (length(trim(full_name)) > 0);
alter table public.member_profiles
  drop constraint if exists member_profiles_first_name_check,
  drop constraint if exists member_profiles_middle_names_check,
  drop constraint if exists member_profiles_surname_check;
create or replace function public.import_member_registry_2026(import_rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare imported integer;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  insert into public.member_registry_2026 as t (pcn_number,full_name,email,phone,zone,premise_name)
  select distinct on (x.pcn_number) x.pcn_number, x.full_name, coalesce(x.email,''),
    regexp_replace(coalesce(x.phone,''), '[^0-9]', '', 'g'), coalesce(x.zone,''), coalesce(x.premise_name,'')
  from jsonb_to_recordset(import_rows) as x(pcn_number text, full_name text, email text, phone text, zone text, premise_name text)
  order by x.pcn_number
  on conflict (pcn_number) do update set full_name = excluded.full_name,
    email = coalesce(nullif(excluded.email,''), t.email), phone = coalesce(nullif(excluded.phone,''), t.phone),
    zone = coalesce(nullif(excluded.zone,''), t.zone), premise_name = coalesce(nullif(excluded.premise_name,''), t.premise_name),
    updated_at = now();
  get diagnostics imported = row_count;
  return imported;
end; $$;

revoke all on function public.import_member_registry_2026(jsonb) from public, anon;
grant execute on function public.import_member_registry_2026(jsonb) to authenticated;

create or replace function public.claim_my_roster_account()
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  current_email text;
  requested_pcn text;
  roster public.member_registry_2026;
  name_parts text[];
  first_part text;
  surname_part text;
  middle_part text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select lower(email) into current_email from auth.users
    where id=auth.uid() and email_confirmed_at is not null;
  if current_email is null then raise exception 'Confirm your email before claiming this member record'; end if;
  select upper(regexp_replace(coalesce(raw_user_meta_data->>'pcn_number',''), '[[:space:]]', '', 'g'))
    into requested_pcn from auth.users where id=auth.uid();
  if coalesce(requested_pcn,'')='' then raise exception 'Enter the PCN number from your 2026 dues record'; end if;

  select * into roster from public.member_registry_2026 r
    where upper(regexp_replace(r.pcn_number, '[[:space:]]', '', 'g'))=requested_pcn for update;
  if not found then raise exception 'We could not match that PCN to the approved 2026 dues list'; end if;
  if roster.email<>'' and lower(roster.email)<>current_email then
    raise exception 'Use the email address on your 2026 dues record to claim this account';
  end if;
  if roster.claimed_user_id is not null and roster.claimed_user_id<>auth.uid() then
    raise exception 'This member record has already been claimed. Contact ACPN Lagos for help';
  end if;
  if roster.claimed_user_id=auth.uid() then
    return jsonb_build_object('full_name',roster.full_name,'pcn_number',roster.pcn_number,
      'phone',roster.phone,'zone',roster.zone,'premise_name',roster.premise_name,
      'dues_2026_paid',roster.dues_2026_paid,'profile_status','active');
  end if;

  name_parts := regexp_split_to_array(trim(roster.full_name), '\s+');
  first_part := name_parts[1];
  surname_part := case when cardinality(name_parts)>1 then name_parts[cardinality(name_parts)] else '' end;
  middle_part := case when cardinality(name_parts)>2 then array_to_string(name_parts[2:cardinality(name_parts)-1], ' ') else '' end;
  update public.member_profiles set
    first_name=first_part, middle_names=middle_part, surname=surname_part,
    pcn_number=roster.pcn_number, account_email=current_email,
    whatsapp_phone=roster.phone, zone=roster.zone, premise_name=roster.premise_name,
    pcn_verification_status='matched', profile_status='active',
    review_message='Claimed from the ACPN Lagos 2026 paid-dues roster.', updated_at=now()
  where user_id=auth.uid() and profile_status in ('incomplete','pending_review','needs_changes','active');
  if not found then raise exception 'Member profile could not be created. Contact ACPN Lagos'; end if;

  update public.member_registry_2026 set claimed_user_id=auth.uid(),claimed_at=coalesce(claimed_at,now()),updated_at=now()
    where pcn_number=roster.pcn_number and (claimed_user_id is null or claimed_user_id=auth.uid());
  return jsonb_build_object('full_name',roster.full_name,'pcn_number',roster.pcn_number,
    'phone',roster.phone,'zone',roster.zone,'premise_name',roster.premise_name,
    'dues_2026_paid',roster.dues_2026_paid,'profile_status','active');
end;
$$;
revoke all on function public.claim_my_roster_account() from public,anon;
grant execute on function public.claim_my_roster_account() to authenticated;

