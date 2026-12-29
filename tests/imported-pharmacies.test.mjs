import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {PGlite} from '@electric-sql/pglite';

test('imported pharmacies and zones are visible before registration without double-counting provisioned accounts',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;
   create table auth.users(id uuid primary key,raw_app_meta_data jsonb);
   create function public.is_admin() returns boolean language sql stable as $$select coalesce(current_setting('test.admin',true),'false')='true'$$;
   create table member_registry_2026(pcn_number text primary key,full_name text,premise_name text,zone text,email text,phone text,claimed_user_id uuid);
   create table member_roster_levies(pcn_number text,premise_name text);
   create table member_profiles(user_id uuid,pcn_number text,zone text);
   insert into member_registry_2026 values('PCN1','Full Member Name','First Pharmacy; Second Pharmacy','IKORODU','one@example.com','08012345678',null),
    ('PCN2','Another Member','First Pharmacy','Not indicated','','',null);
   insert into member_roster_levies values('PCN1','First Pharmacy'),('PCN1','First Pharmacy');
   insert into auth.users values('00000000-0000-4000-8000-000000000001','{"imported_roster_pcn":"PCN1"}');
   insert into member_profiles values('00000000-0000-4000-8000-000000000001','','');set test.admin='true';`);
  await db.exec(readFileSync(new URL('../supabase/migrations/20270411000001_imported_pharmacies_and_zone_reports.sql',import.meta.url),'utf8'));
  const pharmacies=(await db.query('select * from admin_imported_pharmacies()')).rows;
  assert.equal(pharmacies.length,3);assert.equal(Number(pharmacies[0].total_count),3);
  assert.equal(pharmacies.find(row=>row.premise_name==='Second Pharmacy').zone,'IKORODU');
  assert.equal((await db.query("select * from admin_imported_pharmacies('ikorodu')")).rows.length,2);
  assert.equal((await db.query("select * from admin_imported_pharmacies('','second',1,0)")).rows[0].premise_name,'Second Pharmacy');
  assert.equal((await db.query("select * from admin_imported_pharmacies('','',1,2)")).rows.length,1);
  let summary=(await db.query('select admin_roster_zone_statistics() summary')).rows[0].summary;
  assert.equal(summary.total_members,2);assert.equal(summary.imported_members,2);
  assert.deepEqual(summary.by_zone,[{zone:'IKORODU',total:1},{zone:'Not indicated',total:1}]);
  await db.exec("update member_profiles set pcn_number='PCN1',zone='IKEJA'");
  summary=(await db.query('select admin_roster_zone_statistics() summary')).rows[0].summary;
  assert.equal(summary.total_members,2);assert.ok(summary.by_zone.some(row=>row.zone==='IKEJA'));
  await db.exec("set test.admin='false'");
  await assert.rejects(()=>db.query('select * from admin_imported_pharmacies()'),error=>error.code==='42501');
  await assert.rejects(()=>db.query('select admin_roster_zone_statistics()'),error=>error.code==='42501');
  await db.exec('set role anon');
  await assert.rejects(()=>db.query('select * from admin_imported_pharmacies()'),error=>error.code==='42501');
 }finally{await db.close();}
});
