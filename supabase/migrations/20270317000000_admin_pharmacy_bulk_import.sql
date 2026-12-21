-- Admin CSV import for existing pharmacy registers. Imported records are
-- matched to active member accounts and always enter the regular review queue.
create or replace function public.admin_import_member_pharmacies(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare item jsonb; row_number integer:=0; owner_id uuid; pharmacy_id uuid; result jsonb:='[]'::jsonb;
  owner_email text; premise text; address text; zone_name text; lga_name text; lcda_name text;
  practice text; phone text; company_mail text; license text; lat double precision; lon double precision;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if p_rows is null or jsonb_typeof(p_rows)<>'array' then raise exception 'Upload must contain a CSV row array'; end if;
  if jsonb_array_length(p_rows)>500 then raise exception 'Import is limited to 500 rows per upload'; end if;
  for item in select value from jsonb_array_elements(p_rows) loop
    row_number:=row_number+1;
    begin
      owner_email:=lower(trim(coalesce(item->>'owner_email','')));
      premise:=trim(coalesce(item->>'premise_name',''));
      address:=trim(coalesce(item->>'premise_address',''));
      zone_name:=trim(coalesce(item->>'zone',''));
      lga_name:=trim(coalesce(item->>'lga',''));
      lcda_name:=trim(coalesce(item->>'lcda',''));
      practice:=lower(trim(coalesce(item->>'practice_type','retail')));
      phone:=trim(coalesce(item->>'office_phone',''));
      company_mail:=lower(trim(coalesce(item->>'company_email','')));
      license:=trim(coalesce(item->>'pharmacy_license_number',''));
      if owner_email='' or premise='' or address='' or zone_name='' or lga_name='' or item->>'latitude' is null or item->>'longitude' is null then
        raise exception 'Owner email, premise name, address, zone, LGA and coordinates are required';
      end if;
      if practice not in ('retail','wholesale','distribution') then raise exception 'Practice type must be retail, wholesale or distribution'; end if;
      lat:=(item->>'latitude')::double precision; lon:=(item->>'longitude')::double precision;
      if lat not between 6.15 and 6.85 or lon not between 2.55 and 4.10 then raise exception 'Coordinates fall outside supported Lagos bounds'; end if;
      select p.user_id into owner_id from public.member_profiles p
        where lower(trim(p.account_email))=owner_email and p.profile_status='active' limit 1;
      if owner_id is null then raise exception 'No active member account matches owner_email'; end if;
      if exists(select 1 from public.member_pharmacies p where p.owner_user_id=owner_id
        and lower(trim(p.premise_name))=lower(premise) and lower(trim(p.premise_address))=lower(address)) then
        raise exception 'This owner already has a pharmacy with the same name and address';
      end if;
      insert into public.member_pharmacies(owner_user_id,premise_name,premise_address,zone,lga,lcda,practice_type,
        office_phone,company_email,pharmacy_license_number,latitude,longitude,directory_visible,status,review_note)
      values(owner_id,premise,address,zone_name,lga_name,lcda_name,practice,phone,company_mail,license,lat,lon,false,'pending_review',
        'Bulk imported; awaiting ACPN Lagos review.') returning id into pharmacy_id;
      result:=result||jsonb_build_array(jsonb_build_object('row',row_number,'ok',true,'pharmacy_id',pharmacy_id,'premise_name',premise));
    exception when others then
      result:=result||jsonb_build_array(jsonb_build_object('row',row_number,'ok',false,'premise_name',coalesce(premise,''),'error',sqlerrm));
    end;
  end loop;
  return result;
end $$;
revoke all on function public.admin_import_member_pharmacies(jsonb) from public,anon;
grant execute on function public.admin_import_member_pharmacies(jsonb) to authenticated;

-- Attribute import submissions to the signed-in admin while retaining normal
-- member-submitted audit attribution.
create or replace function public.log_pharmacy_submission()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.pharmacy_review_events(pharmacy_id,actor_id,action,note)
  values(new.id,coalesce(auth.uid(),new.owner_user_id),'submitted',
    case when auth.uid() is not null and auth.uid()<>new.owner_user_id then 'Bulk imported by administrator; awaiting ACPN Lagos review.' else 'Pharmacy submitted for ACPN Lagos review.' end);
  return new;
end $$;
