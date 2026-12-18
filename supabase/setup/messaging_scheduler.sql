-- Run after the messaging migration and production deployment.
-- Enable pg_cron and pg_net from Supabase Database > Extensions first.
-- In Supabase Vault create these secrets:
--   messaging_app_url     = https://your-production-domain
--   messaging_cron_secret = the same 24+ character CRON_SECRET set in Vercel
-- No actual secrets belong in this file.
do $$
begin
  if not exists(select 1 from vault.decrypted_secrets where name='messaging_app_url')
    or not exists(select 1 from vault.decrypted_secrets where name='messaging_cron_secret')
  then raise exception 'Create the two messaging secrets in Supabase Vault first.'; end if;
end $$;

select cron.schedule('acpn-member-campaigns','* * * * *', $job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets where name='messaging_app_url' limit 1) || '/api/jobs/messages',
    headers := jsonb_build_object('Content-Type','application/json','Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='messaging_cron_secret' limit 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);

-- Stop sending job invocations if needed:
-- select cron.unschedule('acpn-member-campaigns');
