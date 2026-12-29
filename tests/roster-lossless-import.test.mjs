import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
function load(path,mocks={}){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../${path}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,console,require:name=>{if(name in mocks)return mocks[name];throw Error(name);}});return exports;}
const row={pcn_number:'PCN1',full_name:'Complete name',email:'member@example.com',phone:'08012345678',zone:'IKEJA',premise_name:'First Pharmacy'};
test('duplicate detection checks every field and preserves incomplete and long data',()=>{
 const {buildRoster}=load('src/lib/roster-rows.ts');const long='Long detail '.repeat(2000);
 const result=buildRoster([row,{...row},{...row,email:'another@example.com'},{...row,premise_name:'Second Pharmacy'},{pcn_number:'',full_name:'',email:'invalid email retained',phone:long,zone:'',premise_name:long}]);
 assert.equal(result.records.length,4);assert.equal(result.duplicates,1);assert.equal(new Set(result.records.map(r=>r.pcn_number)).size,4);
 assert.equal(result.records[3].full_name,'');assert.equal(result.records[3].email,'invalid email retained');assert.equal(result.records[3].phone,long.trim());assert.equal(result.records[3].premise_name,long.trim());
});
test('database imports blank and unlimited values, keeps conflicting PCNs separate and safely skips retries',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$select null::uuid$$;
 create function public.is_admin() returns boolean language sql as $$select coalesce(current_setting('test.admin',true),'false')='true'$$;
 create table member_registry_2026(pcn_number text primary key,full_name text not null check(length(trim(full_name))>0),email text not null default '',phone text not null default '',zone text not null default '',premise_name text not null default '');
 create table member_roster_levies(record_key text,membership_year smallint,pcn_number text,full_name text,premise_name text,state_paid boolean,building_levy_paid boolean,national_paid boolean,imported_by uuid,updated_at timestamptz default now(),primary key(record_key,membership_year));set test.admin='true';`);
 await db.exec(readFileSync(new URL('../supabase/migrations/20270412000000_lossless_roster_import_progress.sql',import.meta.url),'utf8'));
 const blank={pcn_number:'',full_name:'',email:'not an email',phone:'x'.repeat(10000),zone:'',premise_name:'y'.repeat(15000)};
 const rows=[row,{...row},{...row,phone:'different'},blank];
 const call=async records=>(await db.query('select admin_import_roster_records($1::jsonb) result',[JSON.stringify(records)])).rows[0].result;
 const first=await call(rows);assert.equal(first.inserted,3);assert.equal(first.duplicates,1);assert.notEqual(first.records[0].registry_key,first.records[2].registry_key);
 const formatted=await call([{...row,phone:'+234 801 234 5678'}]);assert.equal(formatted.inserted,0);assert.equal(formatted.duplicates,1);
 const second=await call([...rows].reverse());assert.equal(second.inserted,0);assert.equal(second.duplicates,4);
 const saved=(await db.query("select * from member_registry_2026 where full_name=''")).rows[0];assert.equal(saved.phone,blank.phone);assert.equal(saved.email,blank.email);assert.equal(saved.source_pcn_number,'');
 await db.query('select admin_import_roster_levies($1::jsonb)',[JSON.stringify([{pcn_number:saved.pcn_number,full_name:'',premise_name:blank.premise_name,membership_year:2026,state_paid:true},{pcn_number:saved.pcn_number,full_name:'',premise_name:blank.premise_name,membership_year:2026,building_levy_paid:true}])]);
 const paid=(await db.query('select * from member_roster_levies')).rows[0];assert.equal(paid.state_paid,true);assert.equal(paid.building_levy_paid,true);assert.equal(paid.full_name,'');assert.equal(paid.premise_name,blank.premise_name);
 await db.exec("set test.admin='false'");await assert.rejects(()=>call([row]),error=>error.code==='42501');
 }finally{await db.close();}
});
