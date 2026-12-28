# ACPN Lagos portal delivery plan

This plan tracks the complete requirements in the ACPN Lagos website upgrade brief. The current branch adds a portal foundation to the CEC survey app; it is not yet a complete production membership system.

## Current foundation

- `/` is the public ACPN Lagos portal home; `/conference` contains CEC 2027 information.
- `/conference/surveys` contains the CEC pre-conference survey. Conference stage and partner surveys are nested under it; the prior survey paths redirect.
- Existing survey tables, reporting, partner data separation and survey administration remain available.
- The project uses Next.js App Router, TypeScript, Tailwind and Supabase. Member and payment work is represented by migrations `20270213000000_member_profiles_and_verification.sql` and `20270214000000_member_dues_payments.sql`.

## Implemented on this branch; requires Supabase deployment/configuration

- Member email signup/sign-in, profile completion, admin review and review history.
- Opt-in searchable directory for active members, filtered by zone, LGA and practice type and searchable by member name, PCN, premises and address. Search runs through narrow PostgreSQL RPCs that return only professional directory fields; email, phone, date of birth and scheme data are not exposed.
- Member government/NGO programme records, LASHMA and partner programme details, member edit flow, administrator verification/audit, zone/LGA/LCDA filters and paginated CSV export.
- Pharmacy premises registration with Lagos coordinate bounds and browser/manual GPS entry, admin approval/review history, staff credential records and verification, member-only nearby search, and paginated admin CSV export.
- Meeting/event creation, configurable recurring meeting dates, zone/class/practice-role eligibility, pre-registration, PCN-confirmed member check-in, attendance history, and paginated admin CSV reporting. Published meetings can show a unique QR link that records check-in against the signed-in member account.
- CEC/MCPD fee setup, Paystack checkout and server-side verification, manual transfer/POS proof review, unique PDF payment receipts with administrator lookup/reissue, and member certificate issuance when attendance and required payment are confirmed. Members can print/save certificates as PDF; certificate numbers have a public verification page. Event receipt migration `20270227000000` requires deployment and verification; it rejects existing duplicate active payments for manual reconciliation.
- Admin membership statistics are aggregated in PostgreSQL and refresh automatically every minute: member status, new accounts, dues collected/outstanding, zone/LGA/LCDA/practice type, programme counts, and the latest meeting attendance.
- Anonymous suspected fake-premises reports with optional Lagos GPS coordinates and an admin investigation queue with change audit.
- Member-submitted pharmacy vacancies with admin approval and automatic exclusion from search after the closing date; members can filter by zone, LGA and job type.
- Private birthday greetings on the member home page, an opt-in setting for member-facing birthday lists, and an admin-only upcoming birthdays list.
- Member support tickets with private member/admin replies, internal admin-only notes and tracked status.
- Administrator-managed public news and notices with drafts, publication, archival and an audit trail. The homepage shows the latest published notices and members can open the public notice list.
- Admin import of the 2026 paid-dues roster. PCN/name and confirmed email candidates are surfaced for human review. There is no direct PCN directory integration, so this does not prove official PCN validity.
- Initial annual dues workflow: admin enters national/state rates, an assigned zone leader enters zonal dues, members can start Paystack checkout or submit transfer/POS evidence, reviewers approve/reject manual evidence, and confirmed payments get unique receipt numbers.
- The agreed defaults are national ₦20,000, Lagos State ₦20,000, zonal amount set by the zonal leader, deadline December 31, 50% penalty after the deadline, expiry March 31. Rate cards are deliberately not auto-published until an admin configures the imported zones.
- Payment and zonal-leader audit records, private evidence storage, service-only Paystack verification and a member payment history.
- Super Admin is now distinct from operational Admin access. The first existing admin account is bootstrapped as Super Admin; Super Admins can assign/remove active-member Admin and Executive access, and the database enforces those checks.
- Members keep one login and can switch between Member, Executive and Admin views when those roles are assigned. Each protected view checks the same account’s role; no session switching is involved.

## Payment items still needed for production acceptance

- Apply both member migrations and configure a server-only `PAYSTACK_SECRET_KEY`, Paystack callback URL and webhook URL `/api/webhooks/paystack`; verify against the live project.
- Add an approved Chairman signature asset and confirm receipt/clearance wording. Dues PDF receipts support a configured signature and state explicitly when it is missing. The clearance artifact is not implemented.
- Confirm the new dues PDF and admin receipt lookup/reissue against the deployed database and payment provider; migration `20270226000000` records administrative reissues. Clearance letters and post-payment membership activation rules remain outstanding. Event certificates currently use browser print/save as PDF and do not include an approved signature or QR image.
- PSNPay API access/specification is not available. Automatic sync, reconciliation and admin refresh/status remain unimplemented.
- Manual evidence is restricted by file type/size and reviewed by an authorized person; automated bank/gateway document authenticity validation is not implemented.
- The owner confirmed that each pharmacy branch pays separately. Migration `20270224000000_branch_dues.sql` adds branch-linked payment attempts, records the branch name and address at payment time, calculates dues from the branch zone and includes a manual reconciliation queue for older member-level payments. Apply it before testing; existing unassigned payments require review before another payment for the same year.
- Dues reminders need scheduling and delivery integration; the messaging campaign system is not yet integrated with annual dues events.

## Remaining requirements in the full brief

1. **Identity and roles:** Members can sign in with email, PCN number or saved WhatsApp number plus their password; account creation and recovery still use email. Login attempts now have persistent cross-instance throttling (eight attempts per 15 minutes, followed by a 15-minute wait); broader API rate limiting, 2FA and backup codes, and password recovery policy remain. Professional roles (owner, superintendent, pharmacist, full-time pharmacist, intern, staff and corporate) can be selected on the member profile and targeted when setting meeting access. Authoritative PCN verification and remaining role/meeting combinations are outstanding. Admins can suspend/restore with a reason and an audit entry; explicit Exco suspension criteria still need approval.
2. **Profile, zones and pharmacy:** zone pages show active leaders and every active member in the zone, including the profile details supplied by members (contact details and date of birth included). Zone access is limited to members of that zone, assigned zonal leaders and state officials. Separate searchable directory and nearby pharmacy search remain opt-in. Complete member fields, verified updates, LGA/LCDA management, QR digital ID, bulk pharmacy import, map-based browsing/export, and authoritative premises/credential verification remain. Premises owners opt into nearby member search; current results are a list ordered by GPS distance and do not render a map or validate exact Lagos boundaries.
3. **Meetings and attendance:** recurring date generation creates separate drafts (up to 12 at a time); executives can change the recurrence pattern for later batches and cancel dates that change. Published meetings have an event-specific QR deep link; signed-in members are checked in under their own account, with database checks for membership eligibility, registration and event time. Persisted recurrence rules, per-date editing, event eligibility snapshots for historical absence reports, and meeting audit remain outstanding. Current virtual event links open an external provider; breakout rooms, recording, polls, chat, document sharing, reactions, spotlight and automated meeting summaries need a provider integration or separate infrastructure.
4. **CEC and MCPD:** shared member login, registration and payment, attendance, verified receipts, certificate eligibility, and certificate-number verification are implemented. Digitally generated certificate PDFs, QR verification, official signature and event clearance artifacts still need completion.
5. **Communications and member services:** official WhatsApp OTP/notifications, email/SMS preferences and templates, and executive role management remain outstanding. Public announcements and notices, job submission and approval, and support ticket conversations are implemented. Birthday greetings and admin lists are implemented; scheduled outbound birthday messages remain to be wired.
6. **Research and safety:** survey/research builder and analytics/export, pharmacy pilot data collection, and reporting workflow are outstanding. Anonymous fake-premises reports with optional location and admin investigation are implemented.
7. **Learning and resources:** CPD courses/enrollment/attendance/certificates, marketplace, searchable archive with view-only handling, drug reference search with a licensed/approved source, and podcast publishing/search/notifications.
8. **Operations and handover:** production backups, security/rate-limit configuration, monitoring, privacy/retention review, data migration reconciliation, staff training, helpdesk/onboarding plan, source/docs handover and production acceptance evidence.

## Inputs still required

- Approved PCN directory or verification API and permission to use it.
- PSNPay integration specification/credentials and a named reconciliation owner.
- Chairman signature artwork and approved receipt/clearance wording.
- Exco suspension rules.
- Approved role/access matrix and authoritative zone/LGA/LCDA list.
- Provider decisions for virtual meetings, drug reference, WhatsApp, SMS and podcast storage/delivery.
- ACPN approval of privacy, retention and consent rules for sensitive profile and programme data.

Do not present unimplemented or unconfigured modules as live. Keep phases reviewable, and verify each module against the brief before calling the portal complete.
