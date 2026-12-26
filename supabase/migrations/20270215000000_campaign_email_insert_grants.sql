-- The WhatsApp migration restricts campaign inserts to an explicit column list.
-- Add the newer email design fields so authenticated admins can save drafts.
grant insert (
  title,
  subject,
  body,
  channels,
  zone,
  whatsapp_template_name,
  whatsapp_template_language,
  whatsapp_variables,
  scheduled_at,
  email_banner_url,
  email_cta_label,
  email_cta_url
) on public.messaging_campaigns to authenticated;
