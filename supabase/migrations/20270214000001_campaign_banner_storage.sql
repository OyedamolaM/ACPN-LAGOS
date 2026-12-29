insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-banners', 'campaign-banners', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Campaign banners are publicly viewable" on storage.objects;
DROP POLICY IF EXISTS "Campaign banners are publicly viewable" ON storage.objects;
create policy "Campaign banners are publicly viewable" on storage.objects
  for select to anon, authenticated using (bucket_id = 'campaign-banners');

drop policy if exists "Admins upload campaign banners" on storage.objects;
DROP POLICY IF EXISTS "Admins upload campaign banners" ON storage.objects;
create policy "Admins upload campaign banners" on storage.objects
  for insert to authenticated with check (bucket_id = 'campaign-banners' and public.is_admin());
