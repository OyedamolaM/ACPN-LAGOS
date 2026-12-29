CREATE TABLE IF NOT EXISTS public.member_event_images (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.member_events(id) on delete cascade,
  url text not null, created_at timestamptz not null default now());
alter table public.member_event_images enable row level security;
revoke all on public.member_event_images from public, anon, authenticated;
grant select, insert, delete on public.member_event_images to authenticated;
DROP POLICY IF EXISTS "Admins manage event pictures" ON public.member_event_images;
create policy "Admins manage event pictures" on public.member_event_images for all to authenticated using (public.is_admin()) with check (public.is_admin());
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('event-images','event-images',true,2097152,array['image/jpeg']) on conflict (id) do nothing;
DROP POLICY IF EXISTS "Admins upload event pictures" ON storage.objects;
create policy "Admins upload event pictures" on storage.objects for insert to authenticated with check (bucket_id='event-images' and public.is_admin());

-- Public view of events open to all members. Meeting links are never returned.
CREATE OR REPLACE FUNCTION public.public_events()
returns table(id uuid, title text, description text, event_type text, venue text, starts_at timestamptz, images text[])
language sql stable security definer set search_path=public as $$
  select e.id,e.title,e.description,e.event_type,e.venue,e.starts_at,
    array(select i.url from member_event_images i where i.event_id=e.id order by i.created_at)
  from member_events e where e.status in ('published','completed') and e.access_scope='all_members'
  order by e.starts_at desc limit 200;
$$;

alter table public.member_marketplace_listings add column if not exists public_approved boolean not null default false;
-- Editing a listing sends it back for approval.
CREATE OR REPLACE FUNCTION public.reset_listing_approval() returns trigger language plpgsql as $$
begin
  if (new.title,new.details,new.category,new.price_kobo) is distinct from (old.title,old.details,old.category,old.price_kobo) then new.public_approved=false; end if;
  return new;
end; $$;
DROP TRIGGER IF EXISTS reset_listing_approval ON public.member_marketplace_listings;
create trigger reset_listing_approval before update on public.member_marketplace_listings for each row execute function public.reset_listing_approval();
CREATE OR REPLACE FUNCTION public.market_listings(include_all boolean default false)
returns table(id uuid, title text, details text, category text, price_kobo bigint, zone text, approved boolean)
language sql stable security definer set search_path=public as $$
  select l.id,l.title,l.details,l.category,l.price_kobo,l.zone,l.public_approved from member_marketplace_listings l
  where l.status='open' and l.side='sell' and (l.public_approved or (include_all and is_admin()))
  order by l.public_approved, l.created_at desc limit 200;
$$;
CREATE OR REPLACE FUNCTION public.approve_listing(target uuid, approved boolean) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Administrator required'; end if;
  update member_marketplace_listings set public_approved=approved where id=target;
end; $$;
revoke all on function public.approve_listing(uuid,boolean) from public, anon;
grant execute on function public.approve_listing(uuid,boolean) to authenticated;
grant execute on function public.public_events(), public.market_listings(boolean) to anon, authenticated;
