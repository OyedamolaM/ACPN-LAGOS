-- Deduplicate Meta webhook retries before sending any automatic replies.
CREATE TABLE IF NOT EXISTS public.messaging_meta_inbound_events (
  message_id text primary key check (length(message_id) between 1 and 200),
  sender_phone text not null check (sender_phone ~ '^[1-9][0-9]{6,14}$'),
  status text not null default 'processing' check (status in ('processing','sent','failed','review','suppressed')),
  reply_text text not null default '' check (length(reply_text) <= 1500),
  provider_id text,
  received_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.messaging_meta_inbound_events enable row level security;
revoke all on public.messaging_meta_inbound_events from public, anon, authenticated;
grant all on public.messaging_meta_inbound_events to service_role;

-- The signed webhook records opt-outs and updates imported channel preferences.
grant select (id, phone, channels), update (channels, updated_at)
  on public.messaging_contacts to service_role;
