alter table public.superintendent_appointments ADD COLUMN IF NOT EXISTS evidence_path text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('superintendent-evidence','superintendent-evidence',false,5242880,array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;
DROP POLICY IF EXISTS "Upload own superintendent evidence" ON storage.objects;
create policy "Upload own superintendent evidence" on storage.objects for insert to authenticated
  with check (bucket_id='superintendent-evidence' and (storage.foldername(name))[1]=auth.uid()::text);
DROP POLICY IF EXISTS "Admins read superintendent evidence" ON storage.objects;
create policy "Admins read superintendent evidence" on storage.objects for select to authenticated
  using (bucket_id='superintendent-evidence' and public.is_admin());

create or replace function public.search_superintendent_pharmacies(term text, for_year int)
returns table(pharmacy_id uuid, premise_name text, premise_address text, zone text, taken boolean)
language sql stable security definer set search_path=public as $$
  select p.id, p.premise_name::text, p.premise_address::text, p.zone::text,
    exists(select 1 from superintendent_appointments a where a.pharmacy_id=p.id and a.year=for_year and a.status='approved')
  from member_pharmacies p
  where p.status='approved' and length(trim(term))>=3
    and strpos(lower(concat_ws(' ',p.premise_name,p.premise_address,p.zone)), lower(trim(term)))>0
    and exists(select 1 from member_profiles m where m.user_id=auth.uid() and m.profile_status='active')
  order by p.premise_name limit 20;
$$;

CREATE OR REPLACE FUNCTION public.attach_superintendent_evidence(target uuid, for_year int, path text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if split_part(path,'/',1) <> auth.uid()::text then raise exception 'Invalid file'; end if;
  update superintendent_appointments set evidence_path=path
  where pharmacy_id=target and year=for_year and user_id=auth.uid() and status='pending';
end; $$;

CREATE OR REPLACE FUNCTION public.superintendent_evidence()
returns table(id uuid, evidence_path text) language sql stable security definer set search_path=public as $$
  select a.id, a.evidence_path from superintendent_appointments a where a.evidence_path is not null and is_admin();
$$;

-- Tells a holder that a change was requested, without naming the requester.
CREATE OR REPLACE FUNCTION public.my_change_requests()
returns table(premise_name text, year int) language sql stable security definer set search_path=public as $$
  select distinct p.premise_name::text, h.year::int from superintendent_appointments h
  join superintendent_appointments r on r.pharmacy_id=h.pharmacy_id and r.year=h.year and r.status='pending' and r.user_id<>h.user_id
  join member_pharmacies p on p.id=h.pharmacy_id
  where h.user_id=auth.uid() and h.status='approved';
$$;

revoke all on function public.attach_superintendent_evidence(uuid,int,text), public.superintendent_evidence(), public.my_change_requests() from public, anon;
grant execute on function public.attach_superintendent_evidence(uuid,int,text), public.superintendent_evidence(), public.my_change_requests() to authenticated;
