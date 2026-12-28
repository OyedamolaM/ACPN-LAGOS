-- Resolve an existing member's PCN or WhatsApp number to the email used by
-- Supabase Auth. The app server calls this with its service role; clients cannot.
create or replace function public.member_login_email_for_identifier(identifier text)
returns text language plpgsql stable security definer set search_path=public as $$
declare normalized text:=lower(trim(coalesce(identifier,''))); digits text; matched_email text; matches integer;
begin
  if normalized='' or char_length(normalized)>254 then return null; end if;
  digits:=regexp_replace(normalized,'[^0-9]','','g');
  select min(p.account_email),count(*)::integer into matched_email,matches
  from public.member_profiles p
  where p.account_email<>'' and (
    regexp_replace(lower(p.pcn_number),'[^a-z0-9]','','g')=regexp_replace(normalized,'[^a-z0-9]','','g')
    or (length(digits)>=7 and regexp_replace(p.whatsapp_phone,'[^0-9]','','g')=digits)
  );
  if matches=1 then return matched_email; end if;
  return null;
end $$;
revoke all on function public.member_login_email_for_identifier(text) from public,anon,authenticated;
grant execute on function public.member_login_email_for_identifier(text) to service_role;

create index if not exists member_profiles_login_pcn_normalized
  on public.member_profiles(regexp_replace(lower(pcn_number),'[^a-z0-9]','','g'))
  where pcn_number<>'';
create index if not exists member_profiles_login_phone_normalized
  on public.member_profiles(regexp_replace(whatsapp_phone,'[^0-9]','','g'))
  where whatsapp_phone<>'';
