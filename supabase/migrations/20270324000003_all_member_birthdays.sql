-- Include every active member with a saved birthday; the old opt-in flag is no longer used.
create or replace function public.member_visible_upcoming_birthdays(days_ahead integer default 7)
returns table(member_name text,birthday_month_day text,zone text,days_until integer)
language sql stable security definer set search_path=public as $$
  with clock as (select (now() at time zone 'Africa/Lagos')::date today), candidates as (
    select p.first_name,p.middle_names,p.surname,p.date_of_birth,p.zone,c.today,
      make_date(extract(year from c.today)::integer,extract(month from p.date_of_birth)::integer,
        least(extract(day from p.date_of_birth)::integer,
          extract(day from (make_date(extract(year from c.today)::integer,extract(month from p.date_of_birth)::integer,1)+interval '1 month - 1 day')::date)::integer)) birthday_this_year
    from public.member_profiles p cross join clock c
    where p.profile_status='active' and p.date_of_birth is not null
      and exists(select 1 from public.member_profiles me where me.user_id=auth.uid() and me.profile_status='active')
  ), upcoming as (select *,case when birthday_this_year>=today then birthday_this_year else (birthday_this_year+interval '1 year')::date end::date next_birthday from candidates)
  select trim(concat_ws(' ',nullif(first_name,''),nullif(middle_names,''),nullif(surname,''))),to_char(date_of_birth,'MM-DD'),zone,(next_birthday-today)::integer
  from upcoming where next_birthday-today between 0 and greatest(0,least(coalesce(days_ahead,7),31))
  order by 4,surname,first_name
$$;
revoke all on function public.member_visible_upcoming_birthdays(integer) from public,anon;
grant execute on function public.member_visible_upcoming_birthdays(integer) to authenticated;

