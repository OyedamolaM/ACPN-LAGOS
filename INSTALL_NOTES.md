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
