-- Member-only buy/sell board with offers. All writes go through ownership-checked RPCs.
CREATE TABLE IF NOT EXISTS public.member_marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  side text not null check(side in ('buy','sell')),
  title text not null check(char_length(trim(title)) between 3 and 160),
  details text not null check(char_length(trim(details)) between 10 and 3000),
  category text not null check(char_length(trim(category)) between 2 and 80),
  price_kobo bigint check(price_kobo is null or price_kobo>=0),
  zone text not null,
  status text not null default 'open' check(status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS member_marketplace_open_recent on public.member_marketplace_listings(created_at desc) where status='open';
CREATE INDEX IF NOT EXISTS member_marketplace_owner_recent on public.member_marketplace_listings(owner_id,created_at desc);

CREATE TABLE IF NOT EXISTS public.member_marketplace_offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.member_marketplace_listings(id) on delete restrict,
  offerer_id uuid not null references auth.users(id) on delete restrict,
  amount_kobo bigint check(amount_kobo is null or amount_kobo>=0),
  message text not null check(char_length(trim(message)) between 2 and 1500),
  status text not null default 'pending' check(status in ('pending','accepted','declined','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
CREATE unique INDEX IF NOT EXISTS member_marketplace_one_pending_offer on public.member_marketplace_offers(listing_id,offerer_id) where status='pending';
CREATE INDEX IF NOT EXISTS member_marketplace_offers_listing on public.member_marketplace_offers(listing_id,created_at desc);
alter table public.member_marketplace_listings enable row level security;
alter table public.member_marketplace_offers enable row level security;
revoke all on public.member_marketplace_listings,public.member_marketplace_offers from public,anon,authenticated;
grant execute on function public.member_has_current_dues_access() to authenticated;

create or replace function public.member_marketplace_board()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb; current_user uuid:=auth.uid();
begin
  if current_user is null or not exists(select 1 from public.member_profiles p where p.user_id=current_user and p.profile_status='active')
    or not public.member_has_current_dues_access() then raise exception 'Active membership with current dues access is required' using errcode='42501'; end if;
  select jsonb_build_object('listings',coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb)) into result
  from (
    select l.id,l.side,l.title,l.details,l.category,l.price_kobo,l.zone,l.status,l.created_at,
      l.owner_id=current_user is_mine,
      trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.middle_names,''),nullif(p.surname,''))) owner_name,
      coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'offerer_name',trim(concat_ws(' ',nullif(op.first_name,''),nullif(op.middle_names,''),nullif(op.surname,''))),
        'amount_kobo',o.amount_kobo,'message',o.message,'status',o.status,'created_at',o.created_at) order by o.created_at desc)
        from public.member_marketplace_offers o join public.member_profiles op on op.user_id=o.offerer_id
        where o.listing_id=l.id and (l.owner_id=current_user or o.offerer_id=current_user)),'[]'::jsonb) offers
    from public.member_marketplace_listings l join public.member_profiles p on p.user_id=l.owner_id
    where l.status='open' or l.owner_id=current_user or exists(select 1 from public.member_marketplace_offers o where o.listing_id=l.id and o.offerer_id=current_user)
  ) x;
  return result;
end $$;
revoke all on function public.member_marketplace_board() from public,anon;
grant execute on function public.member_marketplace_board() to authenticated;

create or replace function public.member_marketplace_create_listing(listing_side text,listing_title text,listing_details text,listing_category text,listing_price_kobo bigint default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare listing_id uuid; current_zone text;
begin
  if auth.uid() is null or not exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active')
    or not public.member_has_current_dues_access() then raise exception 'Active membership with current dues access is required' using errcode='42501'; end if;
  select trim(zone) into current_zone from public.member_profiles where user_id=auth.uid();
  if listing_side not in ('buy','sell') or char_length(trim(coalesce(listing_title,''))) not between 3 and 160
    or char_length(trim(coalesce(listing_details,''))) not between 10 and 3000
    or char_length(trim(coalesce(listing_category,''))) not between 2 and 80 or listing_price_kobo<0 then
    raise exception 'Provide a valid request, category, details and optional non-negative price';
  end if;
  insert into public.member_marketplace_listings(owner_id,side,title,details,category,price_kobo,zone)
    values(auth.uid(),listing_side,trim(listing_title),trim(listing_details),trim(listing_category),listing_price_kobo,current_zone)
    returning id into listing_id;
  return listing_id;
end $$;
revoke all on function public.member_marketplace_create_listing(text,text,text,text,bigint) from public,anon;
grant execute on function public.member_marketplace_create_listing(text,text,text,text,bigint) to authenticated;

create or replace function public.member_marketplace_make_offer(target_listing uuid,offer_amount_kobo bigint,offer_message text)
returns uuid language plpgsql security definer set search_path=public as $$
declare offer_id uuid;
begin
  if auth.uid() is null or not exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active')
    or not public.member_has_current_dues_access() then raise exception 'Active membership with current dues access is required' using errcode='42501'; end if;
  if offer_amount_kobo<0 or char_length(trim(coalesce(offer_message,''))) not between 2 and 1500 then raise exception 'Enter an optional non-negative amount and a short message'; end if;
  if not exists(select 1 from public.member_marketplace_listings l where l.id=target_listing and l.status='open' and l.owner_id<>auth.uid()) then
    raise exception 'This listing is closed or belongs to your account';
  end if;
  insert into public.member_marketplace_offers(listing_id,offerer_id,amount_kobo,message)
    values(target_listing,auth.uid(),offer_amount_kobo,trim(offer_message)) returning id into offer_id;
  return offer_id;
end $$;
revoke all on function public.member_marketplace_make_offer(uuid,bigint,text) from public,anon;
grant execute on function public.member_marketplace_make_offer(uuid,bigint,text) to authenticated;

create or replace function public.member_marketplace_update_offer(target_offer uuid,next_status text)
returns void language plpgsql security definer set search_path=public as $$
declare offer_row public.member_marketplace_offers; listing_owner uuid;
begin
  if auth.uid() is null or not exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active')
    or not public.member_has_current_dues_access() then raise exception 'Active membership with current dues access is required' using errcode='42501'; end if;
  select * into offer_row from public.member_marketplace_offers where id=target_offer for update;
  if not found then raise exception 'Offer not found'; end if;
  select owner_id into listing_owner from public.member_marketplace_listings where id=offer_row.listing_id for update;
  if next_status='withdrawn' and offer_row.offerer_id=auth.uid() and offer_row.status='pending' then
    update public.member_marketplace_offers set status='withdrawn',updated_at=now() where id=target_offer;
  elsif next_status in ('accepted','declined') and listing_owner=auth.uid() and offer_row.status='pending' then
    update public.member_marketplace_offers set status=next_status,updated_at=now() where id=target_offer;
    if next_status='accepted' then
      update public.member_marketplace_listings set status='closed',updated_at=now() where id=offer_row.listing_id;
      update public.member_marketplace_offers set status='declined',updated_at=now()
        where listing_id=offer_row.listing_id and id<>target_offer and status='pending';
    end if;
  else
    raise exception 'You cannot make that change to this offer' using errcode='42501';
  end if;
end $$;
revoke all on function public.member_marketplace_update_offer(uuid,text) from public,anon;
grant execute on function public.member_marketplace_update_offer(uuid,text) to authenticated;

create or replace function public.member_marketplace_close_listing(target_listing uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not exists(select 1 from public.member_profiles p where p.user_id=auth.uid() and p.profile_status='active')
    or not public.member_has_current_dues_access() then raise exception 'Active membership with current dues access is required' using errcode='42501'; end if;
  update public.member_marketplace_listings set status='closed',updated_at=now() where id=target_listing and owner_id=auth.uid() and status='open';
  if not found then raise exception 'Open listing not found for your account' using errcode='42501'; end if;
end $$;
revoke all on function public.member_marketplace_close_listing(uuid) from public,anon;
grant execute on function public.member_marketplace_close_listing(uuid) to authenticated;
