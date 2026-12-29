alter table public.chapter_announcements
  add column if not exists image_url text not null default '',
  add column if not exists author_name text not null default '';
grant select (image_url, author_name) on public.chapter_announcements to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news-images','news-images',true,3145728,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
DROP POLICY IF EXISTS "Publishers upload news images" ON storage.objects;
create policy "Publishers upload news images" on storage.objects for insert to authenticated
  with check (bucket_id = 'news-images' and (public.is_admin() or exists (
    select 1 from public.member_official_roles r where r.user_id = auth.uid() and r.role = 'executive' and r.active)));

create or replace function public.set_announcement_media(notice_id uuid, image text, author text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.chapter_announcements set image_url = coalesce(image,''), author_name = left(trim(coalesce(author,'')),120)
  where id = notice_id and (public.is_admin() or created_by = auth.uid());
  if not found then raise exception 'You cannot change this notice'; end if;
end; $$;
revoke all on function public.set_announcement_media(uuid,text,text) from public, anon;
grant execute on function public.set_announcement_media(uuid,text,text) to authenticated;
