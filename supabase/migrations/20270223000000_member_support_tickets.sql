CREATE TABLE IF NOT EXISTS public.member_support_tickets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  category text not null check(category in ('account','dues_payment','pharmacy','meeting','technical','other')),
  subject text not null check(char_length(trim(subject)) between 4 and 180),
  status text not null default 'open' check(status in ('open','in_progress','waiting_member','resolved','closed')),
  assigned_to uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);
CREATE INDEX IF NOT EXISTS member_support_queue on public.member_support_tickets(status,updated_at desc);
CREATE INDEX IF NOT EXISTS member_support_owner on public.member_support_tickets(owner_id,updated_at desc);
alter table public.member_support_tickets enable row level security;
revoke all on public.member_support_tickets from public,anon,authenticated;
grant select on public.member_support_tickets to authenticated;
DROP POLICY IF EXISTS "Members see their tickets and admins see all" ON public.member_support_tickets;
create policy "Members see their tickets and admins see all" on public.member_support_tickets
  for select to authenticated using(owner_id=auth.uid() or public.is_admin());
grant all on public.member_support_tickets to service_role;

CREATE TABLE IF NOT EXISTS public.member_support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.member_support_tickets(id) on delete restrict,
  sender_id uuid not null references auth.users(id),
  message text not null check(char_length(trim(message)) between 1 and 5000),
  internal_note boolean not null default false,
  created_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS member_support_messages_ticket on public.member_support_messages(ticket_id,created_at);
alter table public.member_support_messages enable row level security;
revoke all on public.member_support_messages from public,anon,authenticated;
grant select on public.member_support_messages to authenticated;
DROP POLICY IF EXISTS "Members see public messages on own tickets and admins see all" ON public.member_support_messages;
create policy "Members see public messages on own tickets and admins see all" on public.member_support_messages
  for select to authenticated using(public.is_admin() or (not internal_note and exists(select 1 from public.member_support_tickets t where t.id=ticket_id and t.owner_id=auth.uid())));
grant all on public.member_support_messages to service_role;

create or replace function public.member_create_support_ticket(ticket_category text,ticket_subject text,initial_message text)
returns uuid language plpgsql security definer set search_path=public as $$
declare created_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if ticket_category not in ('account','dues_payment','pharmacy','meeting','technical','other') or char_length(trim(coalesce(initial_message,''))) not between 1 and 5000 then raise exception 'Enter a valid support category and message'; end if;
  insert into public.member_support_tickets(owner_id,category,subject) values(auth.uid(),ticket_category,trim(ticket_subject)) returning id into created_id;
  insert into public.member_support_messages(ticket_id,sender_id,message) values(created_id,auth.uid(),trim(initial_message)) ON CONFLICT DO NOTHING;
  return created_id;
end $$;
revoke all on function public.member_create_support_ticket(text,text,text) from public,anon;
grant execute on function public.member_create_support_ticket(text,text,text) to authenticated;

create or replace function public.member_reply_support_ticket(target uuid,reply text)
returns void language plpgsql security definer set search_path=public as $$
declare t public.member_support_tickets;
begin
  if auth.uid() is null or char_length(trim(coalesce(reply,''))) not between 1 and 5000 then raise exception 'A sign-in and message are required'; end if;
  select * into t from public.member_support_tickets where id=target and owner_id=auth.uid() for update;
  if not found or t.status in ('resolved','closed') then raise exception 'This ticket is not available for a reply'; end if;
  insert into public.member_support_messages(ticket_id,sender_id,message) values(target,auth.uid(),trim(reply)) ON CONFLICT DO NOTHING;
  update public.member_support_tickets set status='open',updated_at=now() where id=target;
end $$;
revoke all on function public.member_reply_support_ticket(uuid,text) from public,anon;
grant execute on function public.member_reply_support_ticket(uuid,text) to authenticated;

create or replace function public.admin_reply_support_ticket(target uuid,reply text,next_status text default 'waiting_member',internal boolean default false)
returns void language plpgsql security definer set search_path=public as $$
declare t public.member_support_tickets;
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if char_length(trim(coalesce(reply,''))) not between 1 and 5000 or next_status not in ('open','in_progress','waiting_member','resolved','closed') then raise exception 'Enter a valid reply and status'; end if;
  select * into t from public.member_support_tickets where id=target for update;
  if not found then raise exception 'Ticket not found'; end if;
  insert into public.member_support_messages(ticket_id,sender_id,message,internal_note) values(target,auth.uid(),trim(reply),internal) ON CONFLICT DO NOTHING;
  update public.member_support_tickets set status=next_status,assigned_to=auth.uid(),updated_at=now(),closed_at=case when next_status in ('resolved','closed') then now() else null end where id=target;
end $$;
revoke all on function public.admin_reply_support_ticket(uuid,text,text,boolean) from public,anon;
grant execute on function public.admin_reply_support_ticket(uuid,text,text,boolean) to authenticated;

create or replace function public.admin_set_support_status(target uuid,next_status text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if next_status not in ('open','in_progress','waiting_member','resolved','closed') then raise exception 'Invalid status'; end if;
  update public.member_support_tickets set status=next_status,assigned_to=coalesce(assigned_to,auth.uid()),updated_at=now(),closed_at=case when next_status in ('resolved','closed') then now() else null end where id=target;
  if not found then raise exception 'Ticket not found'; end if;
end $$;
revoke all on function public.admin_set_support_status(uuid,text) from public,anon;
grant execute on function public.admin_set_support_status(uuid,text) to authenticated;
