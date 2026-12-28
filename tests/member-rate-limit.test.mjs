import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('rate-limit timestamp fix preserves blocking, expiry, reset and restricted execution',async()=>{
  const db=new PGlite();
  const sql=name=>readFileSync(new URL(`../supabase/migrations/${name}`,import.meta.url),'utf8').replace(/^\uFEFF/,'');
  const key='a'.repeat(64);
  const check=()=>db.query('select * from public.member_login_rate_limit($1,3,900,900)',[key]);
  try {
    await db.exec('create role anon; create role authenticated; create role service_role;');
    await db.exec(sql('20270321000000_member_login_rate_limits.sql'));
    await assert.rejects(check(),error=>error.code==='42804');
    await db.exec(sql('20270324000004_fix_member_login_rate_limit_timestamp.sql'));
    assert.equal((await check()).rows[0].allowed,true);
    assert.equal((await check()).rows[0].allowed,true);
    const blocked=(await check()).rows[0];assert.equal(blocked.allowed,false);assert.equal(blocked.retry_after_seconds,900);
    assert.equal((await check()).rows[0].allowed,false);
    await db.query("update public.member_login_attempt_limits set window_started_at=now()-interval '16 minutes',blocked_until=now()-interval '1 second' where rate_key=$1",[key]);
    assert.equal((await check()).rows[0].allowed,true);
    await db.query('select * from public.member_login_rate_limit($1,3,900,900,true)',[key]);
    assert.equal((await db.query('select * from public.member_login_attempt_limits')).rows.length,0);
    await assert.rejects(()=>db.query("select * from public.member_login_rate_limit('invalid',3,900,900)"),error=>error.code==='P0001');
    const permission=(await db.query("select has_function_privilege('anon','public.member_login_rate_limit(text,integer,integer,integer,boolean)','execute') as anonymous,has_function_privilege('authenticated','public.member_login_rate_limit(text,integer,integer,integer,boolean)','execute') as member,has_function_privilege('service_role','public.member_login_rate_limit(text,integer,integer,integer,boolean)','execute') as service")).rows[0];
    assert.equal(permission.anonymous,false);assert.equal(permission.member,false);assert.equal(permission.service,true);
  } finally {await db.close();}
});
