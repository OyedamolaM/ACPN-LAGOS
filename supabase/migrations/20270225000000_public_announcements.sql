-- Public chapter notices. Drafts and archived notices are restricted to administrators.
CREATE TABLE IF NOT EXISTS public.chapter_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 180),
  summary text not null check (length(trim(summary)) between 1 and 350),
  body text not null check (length(trim(body)) between 1 and 20000),
  category text not null check (category in ('Announcement','Public notice','News')),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (status <> 'published' or published_at is not null)
);
CREATE INDEX IF NOT EXISTS chapter_announcements_public on public.chapter_announcements(published_at desc,id) where status='published';
alter table public.chapter_announcements enable row level security;
revoke all on public.chapter_announcements from public, anon, authenticated;
grant select (id,title,summary,body,category,status,created_at,updated_at,published_at) on public.chapter_announcements to anon, authenticated;
DROP POLICY IF EXISTS "Everyone can read published notices" ON public.chapter_announcements;
create policy "Everyone can read published notices" on public.chapter_announcements for select to anon, authenticated
  using (status='published' and published_at <= now());
DROP POLICY IF EXISTS "Administrators can review all notices" ON public.chapter_announcements;
create policy "Administrators can review all notices" on public.chapter_announcements for select to authenticated
  using (exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin'));
grant all on public.chapter_announcements to service_role;

CREATE TABLE IF NOT EXISTS public.chapter_announcement_events (
  id bigint generated always as identity primary key,
  announcement_id uuid not null references public.chapter_announcements(id) on delete restrict,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('created','updated','published','archived','unpublished')),
  created_at timestamptz not null default now()
);
alter table public.chapter_announcement_events enable row level security;
revoke all on public.chapter_announcement_events from public, anon, authenticated;
grant select on public.chapter_announcement_events to authenticated;
DROP POLICY IF EXISTS "Administrators read notice history" ON public.chapter_announcement_events;
create policy "Administrators read notice history" on public.chapter_announcement_events for select to authenticated
  using (exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin'));
grant all on public.chapter_announcement_events to service_role;

CREATE OR REPLACE FUNCTION public.save_chapter_announcement(notice_id uuid, notice_title text, notice_summary text,
  notice_body text, notice_category text, notice_status text)
returns uuid language plpgsql security definer set search_path=public as $$
declare current_notice public.chapter_announcements; saved_id uuid; action_name text;
begin
  if not exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin') then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  if notice_title is null or length(trim(notice_title)) not between 1 and 180
    or notice_summary is null or length(trim(notice_summary)) not between 1 and 350
    or notice_body is null or length(trim(notice_body)) not between 1 and 20000
    or notice_category not in ('Announcement','Public notice','News')
    or notice_status not in ('draft','published','archived') then
    raise exception 'Complete the notice with a valid category and status';
  end if;
  if notice_id is null then
    insert into public.chapter_announcements(title,summary,body,category,status,created_by,updated_by,published_at)
    values(trim(notice_title),trim(notice_summary),trim(notice_body),notice_category,notice_status,auth.uid(),auth.uid(),case when notice_status='published' then now() else null end)
    returning id into saved_id;
    action_name := case when notice_status='published' then 'published' else 'created' end;
  else
    select * into current_notice from public.chapter_announcements where id=notice_id for update;
    if not found then raise exception 'Notice not found'; end if;
    update public.chapter_announcements set title=trim(notice_title),summary=trim(notice_summary),body=trim(notice_body),
      category=notice_category,status=notice_status,updated_by=auth.uid(),updated_at=now(),
      published_at=case when notice_status='published' and current_notice.status<>'published' then now() else current_notice.published_at end
      where id=notice_id returning id into saved_id;
    action_name := case when current_notice.status=notice_status then 'updated' when notice_status='published' then 'published'
      when notice_status='archived' then 'archived' else 'unpublished' end;
  end if;
  insert into public.chapter_announcement_events(announcement_id,actor_id,action) values(saved_id,auth.uid(),action_name) ON CONFLICT DO NOTHING;
  return saved_id;
end $$;
revoke all on function public.save_chapter_announcement(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.save_chapter_announcement(uuid,text,text,text,text,text) to authenticated;
