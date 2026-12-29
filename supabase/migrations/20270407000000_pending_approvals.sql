CREATE OR REPLACE FUNCTION public.admin_pending_approvals()
returns table(kind text, label text, total bigint) language sql stable security definer set search_path=public as $$
  with q(kind,label) as (
    select 'Member profile', trim(concat_ws(' ',first_name,surname)) from member_profiles where profile_status='pending_review'
    union all select 'Pharmacy', premise_name::text from member_pharmacies where status like 'pending%'
    union all select 'Staff credential', staff_name::text from pharmacy_staff_credentials where status like 'pending%'
    union all select 'Superintendent', p.premise_name::text from superintendent_appointments a join member_pharmacies p on p.id=a.pharmacy_id where a.status='pending'
    union all select 'Bank account', owner from payment_accounts where status='pending'
  )
  select kind, label, count(*) over (partition by kind) from q where is_admin() order by kind, label;
$$;
revoke all on function public.admin_pending_approvals() from public, anon;
grant execute on function public.admin_pending_approvals() to authenticated;
