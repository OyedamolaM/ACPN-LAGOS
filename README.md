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

- `/member/login`, `/member/register`, `/member/profile`, `/member/dues`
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

## Current integration limits and launch checklist

- Members can claim an unclaimed account from the imported 2026 paid-dues roster by PCN, set an email/password, confirm email and enter the portal without an admin activation step. If the roster has an email, it must match the email used for signup. Missing roster email can be added during claim. The roster is not an authoritative PCN directory; official PCN verification still needs an approved PCN data source or integration.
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
