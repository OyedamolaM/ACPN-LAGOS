# ACPN Lagos Portal and CEC 2027 Feedback

A responsive Next.js App Router application for ACPN Lagos conference surveys and member services. It uses TypeScript, Tailwind CSS, Supabase/PostgreSQL and Recharts. AI feedback analysis runs in server routes and never rewrites the original survey responses.

## Local setup

1. Use Node.js 20.9 or later.
2. Copy `.env.example` to `.env.local`. Add the Supabase URL and anon key. Add `OPENAI_API_KEY` only for AI feedback analysis. Add payment, messaging and cron credentials only as server-side variables; never prefix secrets with `NEXT_PUBLIC_`.
3. Install packages with `npm install`.
4. Apply the Supabase migrations in timestamp order to a new project. For an existing project, apply only migrations that have not already run. Review the setup notes below; the messaging extensions and Vault secrets have additional steps.
5. Create or invite the first administrator in Supabase Auth, then assign the trusted user an `admin_roles` row as described in the original setup guide / migration.
6. Run `npm run dev` and open `http://localhost:3000`.

## Main routes

### Public and conference

- `/` - ACPN Lagos portal home.
- `/conference` - CEC 2027 information.
- `/conference/surveys` - pre-conference CEC 2026 feedback and CEC 2027 expectations.
- `/survey/during` and `/survey/post` - during/post event survey routes (available only during their configured windows).
- `/survey/exhibitors/during`, `/survey/exhibitors/post`, and `/survey/partners` - isolated exhibitor/sponsor reporting.
- `/report-premises` - anonymous suspected fake-premises report with optional GPS.
- `/announcements` - public chapter news and notices.
- `/certificates/verify` - public certificate-number verification.

### Member

- `/member/login`, `/member/register`, `/member/activate`, `/member/profile`, `/member/dues`
- `/member/directory`, `/member/programmes`, `/member/pharmacies`
- /member/support - private member support tickets and replies.
- `/member/events`, `/member/jobs`

### Administration

- `/admin` - CEC feedback reporting and module links.
- `/admin/announcements` - administrator drafts, publishes and archives public notices.
- `/admin/statistics` - membership and dues statistics with automatic one-minute refresh.
- `/admin/members`, `/admin/dues`, `/admin/programmes`, `/admin/pharmacies`
- `/admin/meetings` - events, attendance and CEC/MCPD payment review.
- `/admin/jobs`, `/admin/birthdays`, `/admin/premises-reports`, /admin/support - support ticket responses, internal notes and statuses.
- `/admin/events`, `/admin/tasks`, `/admin/partners`, `/admin/messages`

## Supabase migrations and external setup

Apply member migrations `20270213000000` through `20270228000000` after the earlier survey/messaging schema. These add member profiles and roster claims, dues, directory, programmes, pharmacy registry, meetings/events and CEC/MCPD checkout, admin statistics, anonymous premises reports, job moderation, birthdays, member support, branch-linked dues, public announcements and receipt reissue auditing. Migration files are under `supabase/migrations`.

For dues, admins must save a rate for each zone, then assign a zone leader to set that zone's amount. Defaults are national dues NGN 20,000, Lagos State dues NGN 20,000, a December 31 deadline and March 31 expiry in the following year. A 50% penalty applies to Lagos State dues after the deadline; it does not apply to national or zonal dues. Each registered branch pays separately using its own zone's rate. Older member-level payments are not automatically assigned: administrators reconcile them on `/admin/dues` before a new payment can be started for the same year.

For Paystack, configure the server-side `PAYSTACK_SECRET_KEY` in the deployment environment and set the Paystack webhook to `/api/webhooks/paystack`. Both annual dues and CEC/MCPD event transactions are verified server-side. Manual transfer/POS proofs stay pending until an admin reviews them.

Confirmed dues payments have an owner-only PDF download. Administrators can look up the unique receipt number and download it again from `/admin/dues`; reissues are added to the payment audit. Admins can upload or replace the private Chairman's PNG/JPG signature on `/admin/dues`; new dues receipts and approved clearances use it. `ACPN_CHAIRMAN_SIGNATURE_BASE64` remains a server-only fallback. A payment receipt and a membership clearance are separate documents: clearance is available only after administrative membership approval.

Confirmed CEC/MCPD payments also have a PDF receipt in member event payment history. Administrators can look up and reissue one from `/admin/meetings`. Migration `20270227000000_event_payment_receipts.sql` preserves the event details on existing payments and prevents duplicate open or paid attempts for the same event and member. If it reports existing duplicate active payments, reconcile them before applying it; the migration does not discard financial records.

For messaging, `/admin/messages` supports member-list import and campaign scheduling. Brevo email / Termii SMS credentials and Supabase scheduler configuration are documented in `docs/member-campaigns.md` and `supabase/setup/messaging_scheduler.sql`. Do not run scheduler setup until the deployed URL, cron secret, extensions and Vault secrets are configured.

The active schema and security policies live in the migrations. Keep Supabase service-role and provider API keys in server-only environment variables.

## Migration versions after merging main

The incoming messaging/funnel migrations had version collisions with the member migrations on this branch. The member versions remain unchanged; only the incoming files were renamed, with unchanged SQL:

| Original main filename | Filename on this branch |
| --- | --- |
| `20270213000000_campaign_email_design.sql` | `20270213000001_campaign_email_design.sql` |
| `20270214000000_campaign_banner_storage.sql` | `20270214000001_campaign_banner_storage.sql` |
| `20270215000000_campaign_email_insert_grants.sql` | `20270215000001_campaign_email_insert_grants.sql` |
| `20270215000000_preconference_funnel.sql` | `20270215000002_preconference_funnel.sql` |
| `20270216000000_messaging_contact_lists.sql` | `20270216000001_messaging_contact_lists.sql` |
| `20270217000000_message_edit_and_reschedule.sql` | `20270217000001_message_edit_and_reschedule.sql` |
| `20270218000000_campaign_list_update_grant.sql` | `20270218000001_campaign_list_update_grant.sql` |
| `20270219000000_messaging_sms_costs.sql` | `20270219000001_messaging_sms_costs.sql` |

For a database that already ran this branch's member migrations, apply the newly versioned incoming files that are still pending. For a database that previously ran the main-only migrations under their original versions, reconcile the actual schema and migration history before a CLI push; do not blindly rerun historical migrations. No remote migration history was changed by this merge.

## Imported member activation setup

- Apply the member profiles/roster-claims migrations and `20270321000000_member_login_rate_limits.sql` plus `20270322000000_force_first_login_password_change.sql` before importing accounts.
- Configure server-only `SUPABASE_SERVICE_ROLE_KEY`, and the public Supabase URL/anon key.
- In Supabase Auth URL Configuration, allow `https://YOUR-DOMAIN/member/activate/confirm` and `https://YOUR-DOMAIN/member/reset-password/confirm`, plus the matching `http://localhost:3000` URLs for local testing. Set the Site URL to the deployed application origin.
- Member sign-in links to `/member/reset-password`. Email, PCN and phone lookup sends established accounts a Supabase recovery email, unfinished new applicants a verification link, and imported unactivated accounts through roster activation. Missing matches offer alternative identifiers and signup. Resetting a password does not approve membership, grant a role, or remove MFA factors. Keep the recovery email template's Supabase confirmation link. After password reset the user signs in again.
- Configure production Auth email delivery/SMTP. The activation flow uses Supabase Auth's default magic-link email and PKCE cookies; keep its confirmation link in the email template. The member must open the link in the same browser that requested it.
- Test one new imported member through import, activation email, password selection, profile completion, sign out and password login before bulk rollout. Reimporting the roster is safe for existing passwords. No real emails are sent by the automated tests.
- `AUTHENTICATOR_REQUIRED=false` skips the optional authenticator requirement; it does not skip roster-email verification, password setup or administrator-role checks.

## Current integration limits and launch checklist

- Roster import creates unconfirmed Auth accounts for unique working roster emails, using random undisclosed passwords. It preserves existing accounts and passwords and sends no email during import. Join at `/member/register` or `/member/activate` using email, PCN or phone. A unique imported record uses its registered email for activation; shared phone matches require another identifier. If no record exists or its email is missing/shared, the applicant may provide their own email, verify it, choose a password and complete the two-step member/pharmacy profile. A new email never overwrites the roster or automatically claims its PCN: the application goes through administrator review. Draft PCN/phone metadata only prefills the form and grants no ownership or role. Existing accounts keep their passwords. Failed sign-in attempts stay on sign-in with an explanation and alternative identifier choices. Unfinished registrations offer a voluntary continuation link; after all three identifier types fail, the screen suggests Register afresh. Older imports are provisioned on demand. The roster is not an authoritative PCN directory; official PCN verification still needs an approved source.
- PSNPay has no integration specification or credentials in the workspace, so automated sync/reconciliation is not wired.
- The Chairman's signature image still needs to be uploaded by an administrator in the live feature deployment. The membership and dues statistics page is available to administrators; active Executive-role access also requires migration `20270324000000_admin_signature_and_executive_statistics.sql`.
- Event certificates can be printed/saved as PDF in the browser and verified by certificate number. They do not yet include an approved signature or QR graphic.
- Virtual meetings use external provider links; built-in breakout, recording, chat and related meeting services need a provider integration.
- Outbound birthday reminders require scheduled provider delivery. The portal greeting and admin list are in place.
- Survey and member database features depend on applying migrations to the intended Supabase project. `PAYSTACK_SECRET_KEY`, messaging credentials, domains, rate-limits, backups, monitoring and privacy/retention approval require deployment setup. The feature-branch deployment and its Supabase project must be checked separately from `main`.
- The wider brief still includes unfinished modules (CPD learning beyond event attendance, marketplace, resource archive, drug reference, podcasts, research builder, pharmacy pilot data, QR digital IDs, map browsing, role switching, TOTP/backup codes, and full LGA/LCDA administration). Do not represent these as live.

## Project structure

- `src/app`: App Router pages and API routes.
- `src/components`: survey, member and administrator interface.
- `src/lib`: Supabase clients, authentication and payment/provider helpers.
- `supabase/migrations`: schema, grants, RLS policies and database functions.
- `docs/acpn-lagos-portal-plan.md`: implementation status against the full brief.
