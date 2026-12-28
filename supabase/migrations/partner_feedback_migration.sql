alter table public.partner_feedback_responses
  add column if not exists company_name text,
  add column if not exists attended_last_year boolean,
  add column if not exists expectations text,
  alter column organization_type drop not null,
  alter column logistics_rating drop not null,
  alter column overall_rating drop not null;
