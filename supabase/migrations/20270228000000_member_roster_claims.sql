-- Let members claim the account created for them from the approved 2026 dues roster.
-- The roster contains paid members only; claiming activates their portal profile.
alter table public.member_registry_2026
  add column if not exists dues_2026_paid boolean not null default true,
  add column if not exists claimed_user_id uuid unique references auth.users(id),
  add column if not exists claimed_at timestamptz;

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
    first_name=left(first_part,100), middle_names=left(middle_part,150), surname=left(surname_part,100),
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
