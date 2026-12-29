-- Keep zone positions to the agreed list while preserving previous free-text
-- entries under "Others" for members to review or refine.
alter table public.member_profiles
  add column if not exists zone_position_other text not null default '';

update public.member_profiles
set zone_position_other = case
      when lower(trim(zone_position)) in ('past zc','past zone chairman','past zone coordinator') then ''
      when lower(trim(zone_position)) in ('current zc','current zone chairman','current zone coordinator') then ''
      when lower(trim(zone_position)) in ('past zs','past zone secretary') then ''
      when lower(trim(zone_position)) in ('current zs','current zone secretary') then ''
      when lower(trim(zone_position)) in ('','past_zc','current_zc','past_zs','current_zs','other') then zone_position_other
      else left(trim(zone_position),120)
    end,
    zone_position = case
      when lower(trim(zone_position)) in ('past zc','past zone chairman','past zone coordinator') then 'past_zc'
      when lower(trim(zone_position)) in ('current zc','current zone chairman','current zone coordinator') then 'current_zc'
      when lower(trim(zone_position)) in ('past zs','past zone secretary') then 'past_zs'
      when lower(trim(zone_position)) in ('current zs','current zone secretary') then 'current_zs'
      when lower(trim(zone_position)) in ('','past_zc','current_zc','past_zs','current_zs','other') then lower(trim(zone_position))
      else 'other'
    end
where lower(trim(zone_position)) not in ('','past_zc','current_zc','past_zs','current_zs','other');

alter table public.member_profiles
  drop constraint if exists member_profiles_zone_position_allowed;
ALTER TABLE public.member_profiles DROP CONSTRAINT IF EXISTS member_profiles_zone_position_allowed;
ALTER TABLE public.member_profiles DROP CONSTRAINT IF EXISTS member_profiles_zone_position_allowed;
alter table public.member_profiles
  add constraint member_profiles_zone_position_allowed
  check (zone_position in ('','past_zc','current_zc','past_zs','current_zs','other'));

grant update (zone_position_other) on public.member_profiles to authenticated;
