# Automated member campaigns

The messaging worker also queues annual dues reminders on December 1, 17, 24 and 30 (30, 14, 7 and 1 day before the December 31 deadline). It targets active members who still have an unpaid eligible branch for that membership year. A member is contacted only through an existing `messaging_contacts` record whose channel is enabled, and normal unsubscribe suppressions are applied. Keep member contact records current and record the channel permission before enabling reminders. For WhatsApp, set `DUES_REMINDER_WHATSAPP_TEMPLATE_NAME` and `DUES_REMINDER_WHATSAPP_TEMPLATE_LANGUAGE` to an approved Meta template with one body variable containing the reminder and unsubscribe URL; leave the name blank to omit WhatsApp reminders. Email and SMS use the configured Brevo and Termii providers. The reminders are queued by the existing minute scheduler and are idempotent per year, reminder window and channel.

The admin route is `/admin/messages`. Its address book comes only from uploaded Excel files, independently of all survey and partner data.

## Enable sending

1. Run messaging migrations `20270207000000_member_campaigns.sql`, `20270208000000_email_sending_controls.sql`, `20270209000000_email_batch_checkpoints.sql`, `20270210000000_email_allowance_2500.sql`, `20270211000000_meta_whatsapp_campaigns.sql` and `20270212000000_meta_inbound_webhook.sql` in order after existing migrations. Apply only migrations not already applied.
2. Add the messaging environment variables from `.env.example` in Vercel and redeploy. `SUPABASE_SERVICE_ROLE_KEY` belongs only on the server, never in a `NEXT_PUBLIC_` variable. Generate different random 32-character values for `CRON_SECRET` and `MESSAGING_WEBHOOK_SECRET`. Set `APP_URL` to the canonical production origin.
3. In Brevo, create an API key and verify the email sender/domain. Set `BREVO_API_KEY`, `EMAIL_FROM` and `EMAIL_FROM_NAME`. Use Brevo's current sending plan and account limits for the intended volume.
4. In Termii, copy your account-specific HTTPS API base URL and API key. Set `TERMII_BASE_URL`, `TERMII_API_KEY` and your approved `TERMII_SENDER_ID`. Publicity SMS uses the promotional `generic` route, which respects DND and carrier time restrictions. Fund the account before sending.
5. For WhatsApp Cloud API, create a Meta business app, register a WhatsApp Business number, obtain a long-lived system-user access token and phone-number ID, and get an opt-in publicity template approved. Set `META_WHATSAPP_ACCESS_TOKEN`, `META_WHATSAPP_PHONE_NUMBER_ID`, `META_APP_SECRET` and a random `META_WEBHOOK_VERIFY_TOKEN` as server-only Vercel variables. Optionally set `META_WHATSAPP_GRAPH_VERSION` to a supported Graph API version. The campaign form needs the exact approved template name, locale and body variable mapping. Include an opt-out URL as a template body variable. API code cannot bypass Meta sender or template approval.
6. Configure a Brevo transactional email webhook to `https://YOUR_DOMAIN/api/webhooks/brevo` for `delivered`, `hardBounce`, `spam`, `invalid`, `blocked`, `error`, and `unsubscribed`. Configure Bearer authentication with `MESSAGING_WEBHOOK_SECRET`. The endpoint accepts both individual and batched reports. Do not put secrets in the webhook URL.
7. Configure Meta's WhatsApp webhook to `https://YOUR_DOMAIN/api/webhooks/meta-whatsapp`, subscribe to WhatsApp message status and messages, and use `META_WEBHOOK_VERIFY_TOKEN` for the verification challenge. Meta signs webhook POSTs using `META_APP_SECRET`; the endpoint validates the signature and records delivered/failed status by Meta message ID. Incoming text or reply buttons receive one short automated response with venue/date, programme, registration information, or a default help menu. `STOP`, `UNSUBSCRIBE` and `UNSUB` add the number to WhatsApp suppressions so future campaign sends are skipped. Incoming message IDs are stored to avoid repeated replies when Meta retries a webhook.
8. Enable Supabase `pg_cron` and `pg_net`. In Supabase Vault create `messaging_app_url` (production origin) and `messaging_cron_secret` (the same `CRON_SECRET` set in Vercel). Run `supabase/setup/messaging_scheduler.sql` once. It invokes the Next.js worker every minute. No separate backend or Vercel Pro cron is required. If Deployment Protection is enabled, ensure the scheduler can reach this production endpoint; test for a 200 response and the dashboard's Connected status.
9. The dashboard shows the last worker check-in. Campaign activation requires a check-in within five minutes. Credentials configured means variables are present; it does not verify provider account approval, credits or API access. Send a small campaign to consenting team contacts before importing the full membership.

## Import and send

Upload `.xlsx`, with names and contact details on the first sheet and a header row. Match the name, email, phone and optional zone columns. Review the first contacts and invalid-row report. Older `.xls` files must be saved as `.xlsx`. Limits: 2 MB, 10,000 rows and 50 columns per workbook. Import chunks contain at most 500 contacts and can be retried safely after a partial import.

Choose the channels those contacts agreed to receive publicity on and record the permission source. Imports update an existing contact by normalized email, or phone when no email is present. Contacts sharing a phone can still have separate email records. The sending queue deduplicates destinations within each campaign/channel. Existing unsubscribe suppressions survive every reimport.

Create one draft per scheduled reminder. Choose all zones or a specific zone, channels and send time in Lagos time (WAT). `{name}` and `{zone}` are personalised. Email/SMS use the typed text; WhatsApp uses the approved template and the JSON variable map. For example:

```json
{"1":"{name}","2":"{unsubscribe_url}"}
```

Adapt these keys to the actual template. Put the exact approved template content in the campaign preview. An unsubscribe link is automatically appended to email/SMS, and must be included in a WhatsApp variable. SMS content including this link must fit 1,600 characters; carrier segments and charges can vary by content.

Save draft → Review and schedule → inspect per-channel recipient counts → Confirm and schedule. Activation atomically snapshots eligible destinations; a changed recipient count requires a fresh review. An overdue schedule begins on the next worker run. Cancellation stops pending work; an in-flight provider request cannot be recalled.

## Queue and delivery behavior

### Email allowances and safety pauses

The Email sending protections panel in `/admin/messages` shows today's submitted emails, allowance, remaining allowance, queued email count and pause reason. These protections apply across every email campaign using this app. They do not pause SMS or WhatsApp. Unsent emails stay pending; reaching a cap does not complete or cancel their campaign.

Defaults are 1,000 email attempts per Lagos calendar day, checked in batches of 100. Automatic daily increases are off. All settings are editable; an explicitly saved administrator policy is preserved by the upgrade. Every email claim reserves one slot atomically in PostgreSQL across campaigns. Rejected, rate-limited and uncertain attempts also consume a slot conservatively. Daily counters reset at midnight Africa/Lagos; changing settings or resuming never resets used slots.

Apply `20270210000000_email_allowance_2500.sql` after the batch-checkpoint migration to configure the agreed 2,500 daily allowance, batches of 100 and five-minute review waits. It preserves used slots and safety pauses. The daily allowance remains editable in Edit email limits (currently supported up to 10,000). Provider account limits still apply.

After 100 attempts, the queue waits at least five minutes after the last reservation. The next batch requires at least 80 confirmed deliveries, no requests still sending, and failure and complaint rates below the configured thresholds. Healthy batches continue the same day until the daily allowance is reached. Missing reports keep messages queued and are not treated as bounces. The open checkpoint persists across midnight. Batch size and wait changes apply to the next batch; a smaller daily cap also reduces the batch size.

This is delivery monitoring, not proof that domain reputation has been established. Reports and complaints can arrive late; later reports still affect safety checks. Repeated uncertain or rate-limited attempts can hold a checkpoint for manual review. Resuming after an explicit review closes the current checkpoint and starts a new monitoring window, retaining usage, history and suppressions.

At the first worker check on a new day, an increase requires at least 20 provider submissions the previous day (the configurable minimum sample), at least 80% confirmed delivered, and acceptable failure/complaint rates. A day with too little data does not earn an increase. There is no catch-up increase for days with no sending. Later-arriving reports do not retroactively increase a day already initialized. The cap can be adjusted manually after review.

Feedback checks cover submissions in the last seven days, beginning at the current monitoring baseline. Defaults automatically pause at a combined hard-bounce/provider-rejection rate of 2% after the minimum sample, or a spam-complaint rate of 0.1% once a complaint exists. Hard bounces and provider rejections remain separate counts. Missing or delayed delivery alone is not a bounce: if at least the minimum sample of emails are still missing terminal reports after 24 hours, sending pauses with a webhook/reporting warning. These are conservative application settings, not universal safe rates or a guarantee of inbox delivery.

Brevo reports are recorded transactionally and deduplicated by outbox message, so repeated webhook deliveries cannot inflate counts. A new complaint or hard bounce can pause sending on the same webhook transaction. Already submitted/in-flight requests cannot be recalled. Valid matching reports are required: an absent/misconfigured Brevo webhook prevents healthy growth and eventually triggers the missing-report pause.

Admins can pause manually and must enter a review note to resume. Resuming starts a fresh monitoring baseline so the acknowledged historical incident does not immediately pause the queue again. Earlier reports and control actions remain in the database audit history. New reports for submissions before that baseline remain recorded/suppressed but are excluded from the new rate calculation. Suppressions and daily usage are never cleared by resuming. Inspect and fix the cause before resuming; the app cannot verify the truth of the review note.

No live Supabase settings, Vault secrets or scheduler jobs are changed by adding this feature. The new migration must be applied separately before deploying/enabling this version of the worker.

The authenticated worker handles at most 20 messages per invocation within a bounded runtime. Large campaigns are spread over multiple runs. It continues with the admin page closed. `FOR UPDATE SKIP LOCKED` claims prevent overlapping invocations from selecting the same queue entry. Every claimed item is checked against campaign cancellation and suppressions again immediately before sending. Automatic WhatsApp text replies are sent only in response to an inbound WhatsApp message; Meta enforces its current customer service window and account pricing rules. Broad conference invitations remain approved template campaigns and should be categorized according to Meta's template policy, not labeled Utility just to seek a lower rate.

`accepted` means a provider tracking ID was received. Email delivery uses authenticated Brevo reports. Termii delivery checks rotate through accepted SMS records each worker run. Meta WhatsApp delivery reports arrive through the signed webhook. `completed` means all sending attempts have been processed, even if delivery reports are pending or some messages failed. Delivery reports can lag. Results are paginated in groups of 100, and the overview shows the latest 50 campaigns.

Only explicit rate-limit rejections are retried automatically, with a five-minute delay and up to five attempts. Network timeouts, provider 5xx responses, interrupted sends and unknown outcomes become `review`; they are not automatically resent because the provider may already have sent them. Brevo requests also carry a stable idempotency key. Check the provider dashboard before creating a follow-up campaign for these recipients. Failed messages remain visible with the reason; this version has no automatic retry of permanent failures or manual resend button.

Unsubscribe links show a confirmation page on GET and change preferences only on POST, so link scanners do not silently unsubscribe recipients. Unsubscribing suppresses all three channels for the contact's stored addresses. Brevo hard bounces, spam reports and unsubscribe reports suppress the email address automatically. WhatsApp conference templates must include the configured opt-out link; inbound `STOP` also suppresses WhatsApp and removes that channel from imported contacts. The webhook handles basic automated answers, not a general-purpose conversation inbox.

Apply `20270212000000_meta_inbound_webhook.sql` after the Meta campaign migration to enable inbound deduplication. No live message has been sent as part of implementation. A live check requires your provider credentials, approved senders/templates, deployed endpoint, database migrations and enabled scheduler.

## References

- [Brevo sending API](https://developers.brevo.com/reference/send-transac-email)
- [Brevo webhook authentication](https://developers.brevo.com/docs/secured-webhooks)
- [Termii SMS](https://developers.termii.com/messaging-api)
- [Meta WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/overview)
- [Termii message history](https://developers.termii.com/history)
- [Supabase scheduled HTTP requests](https://supabase.com/docs/guides/database/extensions/pg_net)
