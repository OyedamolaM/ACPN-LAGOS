create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'analyst', 'coordinator', 'partner_analyst')),
  created_at timestamptz not null default now()
);
alter table public.admin_roles enable row level security;
revoke all on public.admin_roles from anon, authenticated;
grant select on public.admin_roles to authenticated;
DROP POLICY IF EXISTS "Admins can read their own role" ON public.admin_roles;
create policy "Admins can read their own role" on public.admin_roles for select to authenticated using (user_id = auth.uid());

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admin_roles where user_id = auth.uid() and role in ('admin','analyst','coordinator')) $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

grant select on public.preconference_responses to authenticated;
DROP POLICY IF EXISTS "Admins can review member responses" ON public.preconference_responses;
create policy "Admins can review member responses" on public.preconference_responses
  for select to authenticated using (public.is_admin());

create table if not exists public.during_conference_responses (
  id uuid primary key default gen_random_uuid(), submitted_at timestamptz not null default now(),
  overall_rating smallint not null check (overall_rating between 1 and 5),
  session_usefulness text not null check (session_usefulness in ('very_useful','useful','somewhat_useful','not_useful')),
  comment text not null default '' check (char_length(comment) <= 3000),
  support_needed text not null default '' check (char_length(support_needed) <= 2000)
);
create table if not exists public.post_conference_responses (
  id uuid primary key default gen_random_uuid(), submitted_at timestamptz not null default now(),
  overall_rating smallint not null check (overall_rating between 1 and 5),
  would_recommend boolean not null,
  most_valuable text not null default '' check (char_length(most_valuable) <= 3000),
  improvement_suggestion text not null default '' check (char_length(improvement_suggestion) <= 3000),
  future_topics text not null default '' check (char_length(future_topics) <= 2000)
);
alter table public.during_conference_responses enable row level security;
alter table public.post_conference_responses enable row level security;
revoke all on public.during_conference_responses, public.post_conference_responses from anon, authenticated;
grant insert (overall_rating,session_usefulness,comment,support_needed) on public.during_conference_responses to anon;
grant insert (overall_rating,would_recommend,most_valuable,improvement_suggestion,future_topics) on public.post_conference_responses to anon;
grant select on public.during_conference_responses, public.post_conference_responses to authenticated;
DROP POLICY IF EXISTS "Public can submit during feedback" ON public.during_conference_responses;
create policy "Public can submit during feedback" on public.during_conference_responses for insert to anon with check (true);
DROP POLICY IF EXISTS "Public can submit post feedback" ON public.post_conference_responses;
create policy "Public can submit post feedback" on public.post_conference_responses for insert to anon with check (true);
DROP POLICY IF EXISTS "Admins can review during feedback" ON public.during_conference_responses;
create policy "Admins can review during feedback" on public.during_conference_responses for select to authenticated using (public.is_admin());
DROP POLICY IF EXISTS "Admins can review post feedback" ON public.post_conference_responses;
create policy "Admins can review post feedback" on public.post_conference_responses for select to authenticated using (public.is_admin());

create table if not exists public.partner_feedback_responses (
  id uuid primary key default gen_random_uuid(), submitted_at timestamptz not null default now(),
  organization_type text not null check (organization_type in ('exhibitor','sponsor')),
  event_year smallint not null default 2027 check (event_year between 2026 and 2035),
  overall_rating smallint not null check (overall_rating between 1 and 5),
  value_received text not null default '' check (char_length(value_received) <= 3000),
  logistics_rating smallint not null check (logistics_rating between 1 and 5),
  improvement_suggestion text not null default '' check (char_length(improvement_suggestion) <= 3000),
  future_interest text not null check (future_interest in ('yes','maybe','no'))
);
alter table public.partner_feedback_responses enable row level security;
revoke all on public.partner_feedback_responses from anon, authenticated;
grant insert (organization_type,event_year,overall_rating,value_received,logistics_rating,improvement_suggestion,future_interest) on public.partner_feedback_responses to anon;
DROP POLICY IF EXISTS "Partners can submit partner feedback" ON public.partner_feedback_responses;
create policy "Partners can submit partner feedback" on public.partner_feedback_responses for insert to anon with check (true);

create or replace function public.is_partner_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admin_roles where user_id = auth.uid() and role in ('admin','partner_analyst')) $$;
revoke all on function public.is_partner_admin() from public;
grant execute on function public.is_partner_admin() to authenticated;
grant select on public.partner_feedback_responses to authenticated;
DROP POLICY IF EXISTS "Partner analysts can review partner feedback" ON public.partner_feedback_responses;
create policy "Partner analysts can review partner feedback" on public.partner_feedback_responses
  for select to authenticated using (public.is_partner_admin());

create table if not exists public.feedback_analyses (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null unique references public.preconference_responses(id) on delete cascade,
  sentiment text not null check (sentiment in ('positive','negative','neutral','mixed')),
  category text not null,
  summary text not null,
  themes text[] not null default '{}',
  severity smallint not null check (severity between 1 and 5),
  impact smallint not null check (impact between 1 and 5),
  model text not null,
  analyzed_at timestamptz not null default now()
);
alter table public.feedback_analyses enable row level security;
revoke all on public.feedback_analyses from anon, authenticated;
grant select, insert on public.feedback_analyses to authenticated;
DROP POLICY IF EXISTS "Admins can read feedback analysis" ON public.feedback_analyses;
create policy "Admins can read feedback analysis" on public.feedback_analyses for select to authenticated using (public.is_admin());
DROP POLICY IF EXISTS "Admins can save feedback analysis" ON public.feedback_analyses;
create policy "Admins can save feedback analysis" on public.feedback_analyses for insert to authenticated with check (public.is_admin());

create table if not exists public.improvement_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 180),
  description text not null default '' check (char_length(description) <= 3000),
  department text not null check (department in ('Programme','Operations','Venue','Communications','Partnerships','Digital','Other')),
  priority text not null default 'medium' check (priority in ('low','medium','high','critical')),
  status text not null default 'open' check (status in ('open','in_progress','blocked','done')),
  due_date date,
  source_response_id uuid references public.preconference_responses(id) on delete set null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.improvement_tasks enable row level security;
revoke all on public.improvement_tasks from anon, authenticated;
grant select, insert, update on public.improvement_tasks to authenticated;
DROP POLICY IF EXISTS "Admins can read tasks" ON public.improvement_tasks;
create policy "Admins can read tasks" on public.improvement_tasks for select to authenticated using (public.is_admin());
DROP POLICY IF EXISTS "Admins can create tasks" ON public.improvement_tasks;
create policy "Admins can create tasks" on public.improvement_tasks for insert to authenticated with check (public.is_admin() and created_by = auth.uid());
DROP POLICY IF EXISTS "Admins can update tasks" ON public.improvement_tasks;
create policy "Admins can update tasks" on public.improvement_tasks for update to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.task_activity (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.improvement_tasks(id) on delete cascade,
  actor_id uuid not null default auth.uid() references auth.users(id),
  action text not null,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);
alter table public.task_activity enable row level security;
revoke all on public.task_activity from anon, authenticated;
grant select on public.task_activity to authenticated;
DROP POLICY IF EXISTS "Admins can read task history" ON public.task_activity;
create policy "Admins can read task history" on public.task_activity for select to authenticated using (public.is_admin());

create or replace function public.record_task_activity()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.task_activity(task_id, actor_id, action, after_state) values (new.id, auth.uid(), 'created', to_jsonb(new)) ON CONFLICT DO NOTHING;
    return new;
  end if;
  insert into public.task_activity(task_id, actor_id, action, before_state, after_state)
    values (new.id, auth.uid(), 'updated', to_jsonb(old), to_jsonb(new)) ON CONFLICT DO NOTHING;
  return new;
end; $$;
DROP TRIGGER IF EXISTS improvement_task_activity ON public.improvement_tasks;
create trigger improvement_task_activity after insert or update on public.improvement_tasks
for each row execute function public.record_task_activity();

create or replace function public.set_task_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at = now(); return new; end; $$;
DROP TRIGGER IF EXISTS improvement_task_updated_at ON public.improvement_tasks;
create trigger improvement_task_updated_at before update on public.improvement_tasks
for each row execute function public.set_task_updated_at();
