-- Draft updates include the selected contact list. This column was granted for
-- inserts in the contact-list migration but was missing from draft update grants.
grant update (contact_list_id) on public.messaging_campaigns to authenticated;
