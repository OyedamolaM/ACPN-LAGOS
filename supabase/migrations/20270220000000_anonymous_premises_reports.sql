CREATE TABLE IF NOT EXISTS public.premises_reports (
  id uuid primary key default gen_random_uuid(),
  report_number text not null unique default ('ACPN-RPT-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  premise_name text not null check(char_length(trim(premise_name)) between 2 and 200),
  address text not null check(char_length(trim(address)) between 5 and 500),
  details text not null check(char_length(trim(details)) between 10 and 3000),
  latitude double precision,
  longitude double precision,
  status text not null default 'new' check(status in ('new','investigating','resolved','closed')),
  admin_note text not null default '' check(char_length(admin_note)<=1500),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check((latitude is null and longitude is null) or (latitude between 6.0 and 6.8 and longitude between 2.6 and 4.0))
);
CREATE INDEX IF NOT EXISTS premises_reports_queue on public.premises_reports(status,created_at desc);
alter table public.premises_reports enable row level security;
revoke all on public.premises_reports from public,anon,authenticated;
grant select on public.premises_reports to authenticated;
DROP POLICY IF EXISTS "Admins can review premises reports" ON public.premises_reports;
create policy "Admins can review premises reports" on public.premises_reports for select to authenticated using(public.is_admin());
grant all on public.premises_reports to service_role;

CREATE TABLE IF NOT EXISTS public.premises_report_events (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.premises_reports(id) on delete restrict,
  actor_id uuid references auth.users(id),
  previous_status text not null,
  new_status text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.premises_report_events enable row level security;
revoke all on public.premises_report_events from public,anon,authenticated;
grant select on public.premises_report_events to authenticated;
DROP POLICY IF EXISTS "Admins read premises report audit" ON public.premises_report_events;
create policy "Admins read premises report audit" on public.premises_report_events
  for select to authenticated using(public.is_admin());
grant all on public.premises_report_events to service_role;

create or replace function public.audit_premises_report_update()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status is distinct from old.status or new.admin_note is distinct from old.admin_note then
    insert into public.premises_report_events(report_id,actor_id,previous_status,new_status,note)
      values(new.id,auth.uid(),old.status,new.status,new.admin_note) ON CONFLICT DO NOTHING;
  end if;
  return new;
end $$;
revoke all on function public.audit_premises_report_update() from public,anon,authenticated;
DROP TRIGGER IF EXISTS audit_premises_report_changes ON public.premises_reports;
create trigger audit_premises_report_changes after update on public.premises_reports
  for each row execute function public.audit_premises_report_update();

create or replace function public.submit_anonymous_premises_report(premise text,location text,description text,lat double precision default null,lng double precision default null)
returns text language plpgsql security definer set search_path=public as $$
declare report_id uuid; report_ref text;
begin
  if char_length(trim(coalesce(premise,''))) not between 2 and 200 or char_length(trim(coalesce(location,''))) not between 5 and 500 or char_length(trim(coalesce(description,''))) not between 10 and 3000 then raise exception 'Complete the premises name, address and report details'; end if;
  if (lat is null)<>(lng is null) or (lat is not null and (lat<6.0 or lat>6.8 or lng<2.6 or lng>4.0)) then raise exception 'Location must be within the Lagos reporting area'; end if;
  insert into public.premises_reports(premise_name,address,details,latitude,longitude) values(trim(premise),trim(location),trim(description),lat,lng) returning id,report_number into report_id,report_ref;
  return report_ref;
end $$;
revoke all on function public.submit_anonymous_premises_report(text,text,text,double precision,double precision) from public;
grant execute on function public.submit_anonymous_premises_report(text,text,text,double precision,double precision) to anon,authenticated;

create or replace function public.admin_review_premises_report(target uuid,next_status text,note text default '')
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if next_status not in ('new','investigating','resolved','closed') or char_length(coalesce(note,''))>1500 then raise exception 'Invalid report status or note'; end if;
  update public.premises_reports set status=next_status,admin_note=trim(coalesce(note,'')),reviewed_by=auth.uid(),reviewed_at=now() where id=target;
  if not found then raise exception 'Report not found'; end if;
end $$;
revoke all on function public.admin_review_premises_report(uuid,text,text) from public,anon;
grant execute on function public.admin_review_premises_report(uuid,text,text) to authenticated;
