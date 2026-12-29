import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {PGlite} from '@electric-sql/pglite';
const sql=name=>readFileSync(new URL(`../supabase/migrations/${name}`,import.meta.url),'utf8').replace(/^\uFEFF/,'');
test('confirmed imported 2026 dues produce paid state, national and building entries only, without guessed amounts or dates',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create schema auth;
   create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select null::uuid$$;
   create function public.can_manage_dues_zone(text) returns boolean language sql as $$select true$$;
   create table member_registry_2026(pcn_number text primary key,full_name text,premise_name text,zone text,claimed_user_id uuid);
   create table member_pharmacies(id uuid primary key);
   create table member_roster_levies(record_key text,membership_year smallint,pcn_number text,full_name text,premise_name text,state_paid boolean default false,building_levy_paid boolean default false,national_paid boolean default false,imported_by uuid,updated_at timestamptz default now(),primary key(record_key,membership_year));
   insert into member_registry_2026 values('PCN1','Member One','First Pharmacy','IKEJA',null),('NOPCN-2','','','IKORODU',null),('MANUAL-3','New Member','New Pharmacy','IKEJA',null);
   insert into member_roster_levies(record_key,membership_year,pcn_number,full_name,premise_name,state_paid) values('existing',2026,'PCN1','Member One','First Pharmacy',true),('future',2027,'PCN1','Member One','First Pharmacy',false),('manual',2026,'MANUAL-3','New Member','New Pharmacy',false);`);
  const workflow=sql('20270410000000_membership_workflows_and_payment_ledger.sql');
  await db.exec(workflow.slice(workflow.indexOf('CREATE TABLE IF NOT EXISTS public.member_payment_ledger'),workflow.indexOf('CREATE OR REPLACE FUNCTION public.admin_record_member_payment')));
  const migration=sql('20270413000000_confirm_imported_2026_non_zonal_paid.sql');await db.exec(migration);
  const ledger=(await db.query('select * from member_payment_ledger')).rows;assert.equal(ledger.length,6);
  assert.deepEqual([...new Set(ledger.map(row=>row.levy))].sort(),['building','national','state']);
  for(const row of ledger){assert.equal(row.membership_year,2026);assert.equal(row.amount_kobo,null);assert.equal(row.paid_on,null);assert.equal(row.source,'imported');}
  const other=(await db.query("select state_paid,national_paid,building_levy_paid from member_roster_levies where membership_year=2027 or pcn_number like 'MANUAL-%'")).rows;
  for(const row of other){assert.equal(row.state_paid,false);assert.equal(row.national_paid,false);assert.equal(row.building_levy_paid,false);}
  await db.exec(migration);assert.equal((await db.query('select count(*)::int total from member_payment_ledger')).rows[0].total,6);
 }finally{await db.close();}
});
