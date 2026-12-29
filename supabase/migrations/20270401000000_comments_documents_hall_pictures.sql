CREATE TABLE IF NOT EXISTS public.event_comments (id uuid primary key default gen_random_uuid(), event_id uuid not null references public.member_events(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, author text not null default '', body text not null check(char_length(trim(body)) between 2 and 1000), created_at timestamptz not null default now());
CREATE TABLE IF NOT EXISTS public.chapter_documents (id uuid primary key default gen_random_uuid(), title text not null check(char_length(trim(title))>1), url text not null, created_at timestamptz not null default now());
CREATE TABLE IF NOT EXISTS public.hall_bookings (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id), booking_date date not null,
  purpose text not null check(char_length(trim(purpose)) between 5 and 500), phone text not null check(char_length(trim(phone)) between 7 and 30),
  status text not null default 'pending' check(status in ('pending','approved','rejected')), created_at timestamptz not null default now());
CREATE unique INDEX IF NOT EXISTS hall_one_per_day on public.hall_bookings(booking_date) where status='approved';

alter table public.event_comments enable row level security;
alter table public.chapter_documents enable row level security;
alter table public.hall_bookings enable row level security;
revoke all on public.event_comments, public.chapter_documents, public.hall_bookings from public, anon, authenticated;

-- Comments: public reading without user ids; signed-in members post; own or admin delete.
grant select (id,event_id,author,body,created_at) on public.event_comments to anon, authenticated;
grant insert (event_id,body), delete on public.event_comments to authenticated;
DROP POLICY IF EXISTS "read comments" ON public.event_comments;
create policy "read comments" on public.event_comments for select using (true);
DROP POLICY IF EXISTS "post comments" ON public.event_comments;
create policy "post comments" on public.event_comments for insert to authenticated with check (user_id=auth.uid() and exists(select 1 from public.member_profiles m where m.user_id=auth.uid() and m.profile_status='active'));
DROP POLICY IF EXISTS "delete comments" ON public.event_comments;
create policy "delete comments" on public.event_comments for delete to authenticated using (user_id=auth.uid() or public.is_admin());
CREATE OR REPLACE FUNCTION public.set_comment_author() returns trigger language plpgsql security definer set search_path=public as $$
begin select trim(first_name||' '||surname) into new.author from member_profiles where user_id=new.user_id; return new; end; $$;
DROP TRIGGER IF EXISTS set_comment_author ON public.event_comments;
create trigger set_comment_author before insert on public.event_comments for each row execute function public.set_comment_author();

grant select on public.chapter_documents to anon, authenticated;
grant insert, delete on public.chapter_documents to authenticated;
DROP POLICY IF EXISTS "read documents" ON public.chapter_documents;
create policy "read documents" on public.chapter_documents for select using (true);
DROP POLICY IF EXISTS "admin documents" ON public.chapter_documents;
create policy "admin documents" on public.chapter_documents for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert (booking_date,purpose,phone), update (status) on public.hall_bookings to authenticated;
DROP POLICY IF EXISTS "read bookings" ON public.hall_bookings;
create policy "read bookings" on public.hall_bookings for select to authenticated using (user_id=auth.uid() or public.is_admin());
DROP POLICY IF EXISTS "request booking" ON public.hall_bookings;
create policy "request booking" on public.hall_bookings for insert to authenticated with check (user_id=auth.uid() and status='pending' and booking_date>=current_date);
DROP POLICY IF EXISTS "decide booking" ON public.hall_bookings;
create policy "decide booking" on public.hall_bookings for update to authenticated using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
 ('documents','documents',true,10485760,array['application/pdf']), ('product-images','product-images',true,2097152,array['image/jpeg']) on conflict (id) do nothing;
DROP POLICY IF EXISTS "admin uploads documents" ON storage.objects;
create policy "admin uploads documents" on storage.objects for insert to authenticated with check (bucket_id='documents' and public.is_admin());
DROP POLICY IF EXISTS "members upload product pictures" ON storage.objects;
create policy "members upload product pictures" on storage.objects for insert to authenticated with check (bucket_id='product-images' and (storage.foldername(name))[1]=auth.uid()::text);

alter table public.member_marketplace_listings add column if not exists image_url text not null default '';
CREATE OR REPLACE FUNCTION public.set_listing_picture(target uuid, image text) returns void language plpgsql security definer set search_path=public as $$
begin
  update member_marketplace_listings set image_url=image, public_approved=false where id=target and owner_id=auth.uid();
  if not found then raise exception 'Not your listing'; end if;
end; $$;
drop function public.market_listings(boolean);
CREATE OR REPLACE FUNCTION public.market_listings(include_all boolean default false)
returns table(id uuid, title text, details text, category text, price_kobo bigint, zone text, approved boolean, image_url text)
language sql stable security definer set search_path=public as $$
  select l.id,l.title,l.details,l.category,l.price_kobo,l.zone,l.public_approved,l.image_url from member_marketplace_listings l
  where l.status='open' and l.side='sell' and (l.public_approved or (include_all and is_admin()))
  order by l.public_approved, l.created_at desc limit 200;
$$;
grant execute on function public.market_listings(boolean) to anon, authenticated;
revoke all on function public.set_listing_picture(uuid,text) from public, anon;
grant execute on function public.set_listing_picture(uuid,text) to authenticated;
