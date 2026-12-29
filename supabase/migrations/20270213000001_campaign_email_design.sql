ALTER TABLE public.messaging_campaigns DROP CONSTRAINT IF EXISTS messaging_campaign_cta_pair;
alter table public.messaging_campaigns
  ADD COLUMN IF NOT EXISTS email_banner_url text not null default '' check (length(email_banner_url) <= 2000 and (email_banner_url = '' or email_banner_url ~ '^https://')),
  ADD COLUMN IF NOT EXISTS email_cta_label text not null default '' check (length(email_cta_label) <= 60),
  ADD COLUMN IF NOT EXISTS email_cta_url text not null default '' check (length(email_cta_url) <= 2000 and (email_cta_url = '' or email_cta_url ~ '^https://')),
  add constraint messaging_campaign_cta_pair check ((email_cta_label = '') = (email_cta_url = ''));
