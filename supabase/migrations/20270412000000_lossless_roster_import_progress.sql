-- Missing and long values remain data, not reasons to discard a member.
alter table public.member_registry_2026
  drop constraint if exists member_registry_2026_pcn_number_check,
  drop constraint if exists member_registry_2026_full_name_check,
  drop constraint if exists member_registry_2026_email_check,
  drop constraint if exists member_registry_2026_phone_check,
  drop constraint if exists member_registry_2026_zone_check,
  drop constraint if exists member_registry_2026_premise_name_check;
alter table public.member_registry_2026 add column if not exists source_pcn_number text;
alter table public.member_registry_2026 add column if not exists import_fingerprint text;
create unique index if not exists roster_import_fingerprint on public.member_registry_2026(import_fingerprint) where import_fingerprint is not null;

create or replace function public.roster_phone_comparison(value text)
returns text language sql immutable set search_path=public as $$
  with cleaned as (select regexp_replace(coalesce(value,''),'[+().[:space:]-]','','g') digits)
  select case when digits ~ '^0[0-9]{10}$' then '234'||substr(digits,2)
    when digits ~ '^[789][0-9]{9}$' then '234'||digits else digits end from cleaned
$$;

create or replace function public.admin_import_roster_records(import_rows jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare item jsonb; original_pcn text; member_name text; mail text; telephone text; member_zone text; pharmacy text;
  fingerprint text; record_id text; candidate text; saved integer:=0; skipped integer:=0; suffix integer; results jsonb:='[]'; position integer:=0;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if jsonb_typeof(import_rows)<>'array' or jsonb_array_length(import_rows)>500 then raise exception 'Expected at most 500 rows'; end if;
  perform pg_advisory_xact_lock(70412000);
  for item in select value from jsonb_array_elements(import_rows) loop
    original_pcn:=trim(coalesce(item->>'source_pcn_number',item->>'pcn_number',''));
    member_name:=trim(coalesce(item->>'full_name',''));mail:=trim(coalesce(item->>'email',''));
    telephone:=trim(coalesce(item->>'phone',''));member_zone:=trim(coalesce(item->>'zone',''));pharmacy:=trim(coalesce(item->>'premise_name',''));
    fingerprint:=md5(jsonb_build_array(upper(regexp_replace(original_pcn,'[[:space:]]','','g')),member_name,lower(mail),roster_phone_comparison(telephone),lower(member_zone),pharmacy)::text);
    select r.pcn_number into record_id from member_registry_2026 r where r.import_fingerprint=fingerprint limit 1;
    if record_id is null then
      select r.pcn_number into record_id from member_registry_2026 r
      where upper(regexp_replace(coalesce(r.source_pcn_number,r.pcn_number),'[[:space:]]','','g'))=upper(regexp_replace(original_pcn,'[[:space:]]','','g')) and trim(r.full_name)=member_name
        and lower(trim(r.email))=lower(mail) and roster_phone_comparison(trim(r.phone))=roster_phone_comparison(telephone) and lower(trim(r.zone))=lower(member_zone) and trim(r.premise_name)=pharmacy
      order by r.pcn_number limit 1;
    end if;
    if record_id is not null then skipped:=skipped+1;
    else
      candidate:=upper(regexp_replace(original_pcn,'[[:space:]]','','g'));
      if candidate='' or length(candidate)>100 then candidate:='NOPCN-'||fingerprint; end if;
      record_id:=candidate;suffix:=0;
      while exists(select 1 from member_registry_2026 r where r.pcn_number=record_id) loop
        suffix:=suffix+1;record_id:=candidate||'#'||fingerprint||case when suffix>1 then '-'||suffix else '' end;
      end loop;
      insert into member_registry_2026(pcn_number,full_name,email,phone,zone,premise_name,source_pcn_number,import_fingerprint)
        values(record_id,member_name,mail,telephone,member_zone,pharmacy,original_pcn,fingerprint);
      saved:=saved+1;
    end if;
    results:=results||jsonb_build_array(jsonb_build_object('index',position,'registry_key',record_id));position:=position+1;
  end loop;
  return jsonb_build_object('inserted',saved,'duplicates',skipped,'records',results);
end $$;
revoke all on function public.admin_import_roster_records(jsonb) from public,anon;
grant execute on function public.admin_import_roster_records(jsonb) to authenticated;

-- Paid flags survive missing names and repeated rows with different paid columns.
create or replace function public.admin_import_roster_levies(import_rows jsonb)
returns integer language plpgsql security definer set search_path=public as $$
declare saved integer;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  insert into member_roster_levies as t(record_key,membership_year,pcn_number,full_name,premise_name,state_paid,building_levy_paid,national_paid,imported_by)
  select case when octet_length(lower(regexp_replace(coalesce(nullif(x.pcn_number,''),x.full_name,''),'[^a-zA-Z0-9]','','g')||'|'||regexp_replace(coalesce(x.premise_name,''),'[^a-zA-Z0-9]','','g')))<=1000 then lower(regexp_replace(coalesce(nullif(x.pcn_number,''),x.full_name,''),'[^a-zA-Z0-9]','','g')||'|'||regexp_replace(coalesce(x.premise_name,''),'[^a-zA-Z0-9]','','g')) else 'IMPORT-LEVY-'||md5(coalesce(x.pcn_number,'')||'|'||coalesce(x.premise_name,'')) end,
    x.membership_year,coalesce(x.pcn_number,''),coalesce(x.full_name,''),coalesce(x.premise_name,''),
    bool_or(coalesce(x.state_paid,false)),bool_or(coalesce(x.building_levy_paid,false)),bool_or(coalesce(x.national_paid,false)),auth.uid()
  from jsonb_to_recordset(import_rows) as x(pcn_number text,full_name text,premise_name text,membership_year smallint,state_paid boolean,building_levy_paid boolean,national_paid boolean)
  group by 1,2,3,4,5
  on conflict(record_key,membership_year) do update set state_paid=t.state_paid or excluded.state_paid,
    building_levy_paid=t.building_levy_paid or excluded.building_levy_paid,national_paid=t.national_paid or excluded.national_paid,updated_at=now();
  get diagnostics saved=row_count;return saved;
end $$;
revoke all on function public.admin_import_roster_levies(jsonb) from public,anon;
grant execute on function public.admin_import_roster_levies(jsonb) to authenticated;
