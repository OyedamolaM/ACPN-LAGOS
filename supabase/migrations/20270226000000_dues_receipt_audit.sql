-- Record administrative receipt reissues without changing the original payment.
CREATE OR REPLACE FUNCTION public.admin_log_dues_receipt_reissue(payment uuid)
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_dues_payments;
begin
  if not exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin') then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  select * into p from public.member_dues_payments where id=payment for update;
  if not found or p.status<>'paid' or p.receipt_number is null then raise exception 'Confirmed receipt not found'; end if;
  insert into public.member_dues_payment_events(payment_id,actor_id,action,detail)
    values(p.id,auth.uid(),'receipt_reissued',jsonb_build_object('receipt_number',p.receipt_number)) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.admin_log_dues_receipt_reissue(uuid) from public,anon;
grant execute on function public.admin_log_dues_receipt_reissue(uuid) to authenticated;
