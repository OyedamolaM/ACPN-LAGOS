import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {PGlite} from '@electric-sql/pglite';
const sql=name=>readFileSync(new URL(`../supabase/migrations/${name}`,import.meta.url),'utf8').replace(/^\uFEFF/,'');
test('profile and zonal approval are both required; other zones cannot approve',async()=>{
 const db=new PGlite();
 const member='00000000-0000-4000-8000-000000000001',admin='00000000-0000-4000-8000-000000000002',leader='00000000-0000-4000-8000-000000000003';
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
   create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
   create function public.is_admin() returns boolean language sql stable as $$select coalesce(current_setting('test.admin',true),'false')='true'$$;`);
  await db.exec(sql('20270213000000_member_profiles_and_verification.sql'));
  await db.exec(`create table public.member_zone_leaders(user_id uuid,zone text,active boolean);
   create function public.can_manage_dues_zone(wanted text) returns boolean language sql stable as $$select is_admin() or exists(select 1 from member_zone_leaders where user_id=auth.uid() and active and zone=wanted)$$;
   insert into auth.users(id,email) values('${member}','member@example.com'),('${admin}','admin@example.com'),('${leader}','leader@example.com');`);
  const migration=sql('20270410000000_membership_workflows_and_payment_ledger.sql');
  await db.exec(migration.slice(0,migration.indexOf('CREATE TABLE IF NOT EXISTS public.member_payment_ledger')));
  await db.exec(`insert into member_profiles(user_id,profile_status,zone) values('${member}','active','Ikeja');set test.uid='${admin}';set test.admin='true'`);
  assert.equal((await db.query('select profile_status from member_profiles')).rows[0].profile_status,'pending_review');
  await assert.rejects(()=>db.query("select review_signup_stage($1,'profile','approved','',false)",[member]),/Confirm the PCN/);
  assert.equal((await db.query("select review_signup_stage($1,'profile','approved','Checked',true) result",[member])).rows[0].result,'pending_review');
  await db.exec(`set test.uid='${leader}';set test.admin='false';insert into member_zone_leaders values('${leader}','Badagry',true)`);
  await assert.rejects(()=>db.query("select review_signup_stage($1,'zone','approved','Reviewed',false)",[member]),/Assigned zonal/);
  await db.exec("update member_zone_leaders set zone='Ikeja'");
  assert.equal((await db.query("select review_signup_stage($1,'zone','approved','Reviewed',false) result",[member])).rows[0].result,'active');
  await assert.rejects(()=>db.query("select review_signup_stage($1,'profile','approved','',true)",[member]),/Administrator required/);
 }finally{await db.close();}
});
