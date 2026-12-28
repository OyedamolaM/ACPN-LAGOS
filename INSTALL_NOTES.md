# ACPN fixes: how to install

This zip holds only new and changed files. Do not replace your project with it.

1. Back up your project and database. Work on a test copy first.
2. Extract into the project root and allow matching files to be replaced.
   If you edited any of those files since sending the update zip, compare before replacing.
3. Run the new migrations in supabase/migrations in filename order (20270402 to 20270407).
4. Set PAYSTACK_SECRET_KEY (test key first) and SUPABASE_SERVICE_ROLE_KEY on the server only.
5. Run a full build.
6. Test: repeat payment, superintendent request with evidence, new pharmacy, bank account setup
   and approval, branch linking, members directory, error report, popups on a phone.

## Not included
Payments to subaccounts, multi-split, monthly zonal billing, separate signup approval queues,
imported payment records, unassigned branches, admin payment/member actions and activity log,
rest of the dashboards and sidebar cleanup, superintendent email/text alerts, Excel import failure.

Payments do NOT go to the new subaccounts yet.

## Check
The repeat-payment block assumes every dues payment includes state dues.
Only a syntax check has been run.
