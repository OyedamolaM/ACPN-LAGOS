# ui-redesign corrections

Built against your ui-redesign zip. Extract into the project root and replace matching files.
Production build passes. 7 messaging tests pass.

Database: run migrations 20270325 to 20270408 that are not yet applied, in filename order.
All ran on an empty in-memory database with stand-in auth/storage; 20270302 (older) stops there
only because it needs an existing admin. Test on a copy of your real data first.

Server env: SUPABASE_SERVICE_ROLE_KEY and PAYSTACK_SECRET_KEY (test key first).

Payments: annual and monthly dues now split to subaccounts. Online checkout is REFUSED until every
account needed is set up and approved (national, lagos, the zone; building falls back to lagos).
Set these up before deploying. Lagos pays the Paystack fee when included, otherwise the largest share.
Keep the existing Paystack webhook URL. Event payments are unchanged.
Manual transfer and POS payments are not split.

Imported pharmacies and zone reporting now read the existing Excel roster, even
before members finish signing in or submit premises for approval. No re-import
is required for records already saved. Missing zones remain as supplied by Excel.
The optional 20270411000001 migration adds admin-only reporting RPCs; the UI also
works through the existing roster RLS policies when these RPCs are not installed.
Imported premises are not automatically approved and have no invented GPS data.

Roster import update: apply 20270412000000_lossless_roster_import_progress.sql
before using the updated importer. It permits blank names and long fields and
adds an admin-only importer that compares all mapped details, keeps conflicting
PCNs as separate records, and skips identical saved records on retries. Existing
records are retained. Source PCNs are stored separately from internal record keys.
Member data saves in batches of 200, with progress and confirmed counts. Follow-up
and payment failures are reported separately after member rows have saved.
Account preparation is now a separate button with its own progress, so saving a
roster does not wait for Auth user creation. Existing passwords are not changed.
The migration was tested locally, not applied remotely: the linked management
connection returned 403 for database access.

20270413000000 confirms the Secretariat's instruction that the imported 2026
roster has paid State/membership, National and Building dues. It backfills missing
2026 paid flags and their imported ledger entries. It excludes MANUAL member
records, does not record zonal payments, and does not mark 2027 paid. Amounts and
payment dates remain unknown. Apply this migration to update existing imports;
another Excel upload is not required. New imports display the explicit 2026
paid-list setting, which is enabled by default for this confirmed list.
