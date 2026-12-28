import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('birthday lists include all active members and remain restricted to active viewers', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('test.viewer',true),'')::uuid
      $$;
      create table public.member_profiles (
        user_id uuid, first_name text, middle_names text default '', surname text,
        date_of_birth date, zone text, profile_status text, birthday_visible boolean default false
      );
      insert into public.member_profiles values
        ('00000000-0000-0000-0000-000000000001','Active','','Member',
          (now() at time zone 'Africa/Lagos')::date - interval '40 years','Zone A','active',false),
        ('00000000-0000-0000-0000-000000000002','Pending','','Member',
          (now() at time zone 'Africa/Lagos')::date - interval '35 years','Zone A','pending_review',true);
    `);
    await db.exec(readFileSync(new URL('../supabase/migrations/20270324000003_all_member_birthdays.sql',import.meta.url),'utf8'));
    await db.exec("set test.viewer='00000000-0000-0000-0000-000000000001'");
    const result = await db.query('select * from public.member_visible_upcoming_birthdays(7)');
    assert.equal(result.rows.length,1);
    assert.equal(result.rows[0].member_name,'Active Member');
    assert.equal(result.rows[0].days_until,0);
    assert.match(result.rows[0].birthday_month_day,/^\d{2}-\d{2}$/);
    assert.equal(result.rows[0].date_of_birth,undefined);
    await db.exec("set test.viewer='00000000-0000-0000-0000-000000000002'");
    assert.equal((await db.query('select * from public.member_visible_upcoming_birthdays(7)')).rows.length,0);
    await db.exec("set test.viewer=''");
    assert.equal((await db.query('select * from public.member_visible_upcoming_birthdays(7)')).rows.length,0);
    const permissions = await db.query("select has_function_privilege('anon','public.member_visible_upcoming_birthdays(integer)','execute') as anonymous, has_function_privilege('authenticated','public.member_visible_upcoming_birthdays(integer)','execute') as signed_in");
    assert.equal(permissions.rows[0].anonymous,false);
    assert.equal(permissions.rows[0].signed_in,true);
  } finally { await db.close(); }
});
