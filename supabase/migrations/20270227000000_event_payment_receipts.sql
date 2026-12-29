-- Keep event receipt details even when the event is later changed or closed.
alter table public.member_event_payments
  ADD COLUMN IF NOT EXISTS event_title_snapshot text,
  ADD COLUMN IF NOT EXISTS event_type_snapshot text,
  ADD COLUMN IF NOT EXISTS event_starts_at_snapshot timestamptz,
  ADD COLUMN IF NOT EXISTS event_ends_at_snapshot timestamptz;
update public.member_event_payments p set event_title_snapshot=e.title,event_type_snapshot=e.event_type,
  event_starts_at_snapshot=e.starts_at,event_ends_at_snapshot=e.ends_at
from public.member_events e where e.id=p.event_id;
alter table public.member_event_payments alter column event_title_snapshot set not null,
  alter column event_type_snapshot set not null, alter column event_starts_at_snapshot set not null,
  alter column event_ends_at_snapshot set not null;

CREATE OR REPLACE FUNCTION public.snapshot_member_event_payment()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  select title,event_type,starts_at,ends_at into new.event_title_snapshot,new.event_type_snapshot,new.event_starts_at_snapshot,new.event_ends_at_snapshot
    from public.member_events where id=new.event_id;
  if not found then raise exception 'Event not found'; end if;
  return new;
end $$;
revoke all on function public.snapshot_member_event_payment() from public,anon,authenticated;
DROP TRIGGER IF EXISTS snapshot_member_event_payment_before_insert ON public.member_event_payments;
create trigger snapshot_member_event_payment_before_insert before insert on public.member_event_payments
  for each row execute function public.snapshot_member_event_payment();

-- Do not silently discard duplicate historical attempts. Resolve them before applying.
do $$ begin
  if exists(select 1 from public.member_event_payments where status in ('pending','manual_pending','paid')
    group by event_id,user_id having count(*)>1) then
    raise exception 'Duplicate active event payments exist. Reconcile the affected event and member records before applying this migration.';
  end if;
end $$;
CREATE unique INDEX IF NOT EXISTS member_event_payments_one_open_or_paid
  on public.member_event_payments(event_id,user_id) where status in ('pending','manual_pending','paid');

CREATE OR REPLACE FUNCTION public.cancel_member_event_manual_payment(target_payment uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  update public.member_event_payments set status='cancelled',updated_at=now()
    where id=target_payment and user_id=auth.uid() and status='pending' and payment_method in ('manual_transfer','pos');
  if not found then raise exception 'Only an unsubmitted manual payment can be cancelled'; end if;
  insert into public.member_event_payment_events(payment_id,actor_id,action) values(target_payment,auth.uid(),'payment_cancelled') ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.cancel_member_event_manual_payment(uuid) from public,anon;
grant execute on function public.cancel_member_event_manual_payment(uuid) to authenticated;

-- A payer can still obtain a receipt after an event is completed or access changes.
CREATE OR REPLACE FUNCTION public.member_event_receipt_data(target_payment uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select jsonb_build_object('payment',jsonb_build_object('id',p.id,'user_id',p.user_id,'receipt_number',p.receipt_number,
    'provider_reference',p.provider_reference,'paid_at',p.paid_at,'payer_email',p.payer_email,'payment_method',p.payment_method,
    'amount_kobo',p.amount_kobo,'event_title',p.event_title_snapshot,'event_type',p.event_type_snapshot,
    'event_starts_at',p.event_starts_at_snapshot,'event_ends_at',p.event_ends_at_snapshot),
    'member',jsonb_build_object('first_name',m.first_name,'middle_names',m.middle_names,'surname',m.surname,'pcn_number',m.pcn_number,'profile_status',m.profile_status))
  into result from public.member_event_payments p join public.member_profiles m on m.user_id=p.user_id
  where p.id=target_payment and p.status='paid' and p.receipt_number is not null and p.paid_at is not null
    and (p.user_id=auth.uid() or exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin'));
  return result;
end $$;
revoke all on function public.member_event_receipt_data(uuid) from public,anon;
grant execute on function public.member_event_receipt_data(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_log_event_receipt_reissue(target_payment uuid)
returns void language plpgsql security definer set search_path=public as $$
declare p public.member_event_payments;
begin
  if not exists(select 1 from public.admin_roles where user_id=auth.uid() and role='admin') then raise exception 'Administrator required' using errcode='42501'; end if;
  select * into p from public.member_event_payments where id=target_payment for update;
  if not found or p.status<>'paid' or p.receipt_number is null then raise exception 'Confirmed event receipt not found'; end if;
  insert into public.member_event_payment_events(payment_id,actor_id,action,detail)
    values(p.id,auth.uid(),'receipt_reissued',jsonb_build_object('receipt_number',p.receipt_number)) ON CONFLICT DO NOTHING;
end $$;
revoke all on function public.admin_log_event_receipt_reissue(uuid) from public,anon;
grant execute on function public.admin_log_event_receipt_reissue(uuid) to authenticated;
