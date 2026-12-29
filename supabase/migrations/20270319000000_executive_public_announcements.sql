-- Give active executives a scoped path to publish official public notices.
grant select (created_by) on public.chapter_announcements to authenticated;

DROP POLICY IF EXISTS "Executives read notices they created" ON public.chapter_announcements;
create policy "Executives read notices they created"
  on public.chapter_announcements for select to authenticated
  using (created_by=auth.uid() and exists(
    select 1 from public.member_official_roles r where r.user_id=auth.uid() and r.role='executive' and r.active
  ));

create or replace function public.save_chapter_announcement(notice_id uuid, notice_title text, notice_summary text,
  notice_body text, notice_category text, notice_status text)
returns uuid language plpgsql security definer set search_path=public as $$
declare current_notice public.chapter_announcements; saved_id uuid; action_name text; admin_user boolean; executive_user boolean;
begin
  admin_user:=public.is_admin();
  select exists(select 1 from public.member_official_roles r where r.user_id=auth.uid() and r.role='executive' and r.active)
    into executive_user;
  if not admin_user and not executive_user then raise exception 'Administrator or active Executive required' using errcode='42501'; end if;
  if notice_title is null or length(trim(notice_title)) not between 1 and 180
    or notice_summary is null or length(trim(notice_summary)) not between 1 and 350
    or notice_body is null or length(trim(notice_body)) not between 1 and 20000
    or notice_category not in ('Announcement','Public notice','News')
    or notice_status not in ('draft','published','archived') then
    raise exception 'Complete the notice with a valid category and status';
  end if;
  if not admin_user and notice_status='archived' then raise exception 'Only administrators can archive notices' using errcode='42501'; end if;
  if notice_id is null then
    insert into public.chapter_announcements(title,summary,body,category,status,created_by,updated_by,published_at)
    values(trim(notice_title),trim(notice_summary),trim(notice_body),notice_category,notice_status,auth.uid(),auth.uid(),case when notice_status='published' then now() else null end)
    returning id into saved_id;
    action_name:=case when notice_status='published' then 'published' else 'created' end;
  else
    select * into current_notice from public.chapter_announcements where id=notice_id
      and (admin_user or created_by=auth.uid()) for update;
    if not found then raise exception 'Notice not found or you do not have access to edit it' using errcode='42501'; end if;
    update public.chapter_announcements set title=trim(notice_title),summary=trim(notice_summary),body=trim(notice_body),
      category=notice_category,status=notice_status,updated_by=auth.uid(),updated_at=now(),
      published_at=case when notice_status='published' and current_notice.status<>'published' then now() else current_notice.published_at end
      where id=notice_id returning id into saved_id;
    action_name:=case when current_notice.status=notice_status then 'updated' when notice_status='published' then 'published'
      when notice_status='archived' then 'archived' else 'unpublished' end;
  end if;
  insert into public.chapter_announcement_events(announcement_id,actor_id,action) values(saved_id,auth.uid(),action_name) ON CONFLICT DO NOTHING;
  return saved_id;
end $$;
revoke all on function public.save_chapter_announcement(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.save_chapter_announcement(uuid,text,text,text,text,text) to authenticated;
