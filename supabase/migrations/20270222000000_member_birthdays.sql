alter table public.member_profiles ADD COLUMN IF NOT EXISTS birthday_visible boolean not null default false;
grant update(birthday_visible) on public.member_profiles to authenticated;

create or replace function public.admin_upcoming_member_birthdays(days_ahead integer default 30)
returns table(member_name text,date_of_birth date,zone text,premise_name text,days_until integer)
language sql stable security definer set search_path=public as $$
  with clock as (select (now() at time zone 'Africa/Lagos')::date today), candidates as (
    select p.first_name,p.middle_names,p.surname,p.date_of_birth,p.zone,p.premise_name,c.today,
      make_date(extract(year from c.today)::integer,extract(month from p.date_of_birth)::integer,
        least(extract(day from p.date_of_birth)::integer,
          extract(day from (make_date(extract(year from c.today)::integer,extract(month from p.date_of_birth)::integer,1)+interval '1 month - 1 day')::date)::integer)) as birthday_this_year
    from public.member_profiles p cross join clock c
    where p.profile_status='active' and p.date_of_birth is not null and public.is_admin()
  ), upcoming as (
    select *,case when birthday_this_year>=today then birthday_this_year else (birthday_this_year+interval '1 year')::date end::date next_birthday
    from candidates
  )
  select trim(concat_ws(' ',nullif(first_name,''),nullif(middle_names,''),nullif(surname,''))),date_of_birth,zone,premise_name,(next_birthday-today)::integer
  from upcoming where next_birthday-today between 0 and greatest(0,least(coalesce(days_ahead,30),365))
  order by 5,surname,first_name
$$;
revoke all on function public.admin_upcoming_member_birthdays(integer) from public,anon;
grant execute on function public.admin_upcoming_member_birthdays(integer) to authenticated;
create or replace function public.member_visible_upcoming_birthdays(days_ahead integer default 7)
returns table(member_name text,birthday_month_day text,zone text,days_until integer)
language sql stable security definer set search_path=public as $$
  with clock as (select (now() at time zone 'Africa/Lagos')::date today), candidates as (
    select p.first_name,p.middle_names,p.surname,p.date_of_birth,p.zone,c.today,
      make_date(extract(year from c.today)::integer,extract(month from p.date_of_birth)::integer,
        least(extract(day from p.date_of_birth)::integer,
          extract(day from (make_date(extract(year from c.today)::integer,extract(month from p.date_of_birth)::integer,1)+interval '1 month - 1 day')::date)::integer)) birthday_this_year
    from public.member_profiles p cross join clock c
    where p.profile_status='active' and p.birthday_visible and p.date_of_birth is not null
      and exists(select 1 from public.member_profiles me where me.user_id=auth.uid() and me.profile_status='active')
  ), upcoming as (select *,case when birthday_this_year>=today then birthday_this_year else (birthday_this_year+interval '1 year')::date end::date next_birthday from candidates)
  select trim(concat_ws(' ',nullif(first_name,''),nullif(middle_names,''),nullif(surname,''))),to_char(date_of_birth,'MM-DD'),zone,(next_birthday-today)::integer
  from upcoming where next_birthday-today between 0 and greatest(0,least(coalesce(days_ahead,7),31))
  order by 4,surname,first_name
$$;
revoke all on function public.member_visible_upcoming_birthdays(integer) from public,anon;
grant execute on function public.member_visible_upcoming_birthdays(integer) to authenticated;
