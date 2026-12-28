import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url);
const first='\u1eccl\u00e1'.repeat(110),middle='Ad\u00e9'.repeat(130),surname='\u1ecc\u0300r\u1eb9\u0301'.repeat(140);
const fullName=`${first} ${middle} ${surname}`;
const row={pcn_number:'PCN999',full_name:fullName,email:'member@example.com',phone:'2348012345678',zone:'Zone A',premise_name:'Test Pharmacy'};
function load(path,mocks={}){
  const exports={};const code=ts.transpileModule(readFileSync(new URL(`../${path}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(code,{exports,console,require(name){if(name in mocks)return mocks[name];return require(name);}});return exports;
}
test('roster preparation and API preserve names longer than 1000 characters',async()=>{
  const {buildRoster}=load('src/lib/roster-rows.ts');const prepared=buildRoster([row]);
  assert.equal(prepared.records[0].full_name,fullName);assert.equal(prepared.notes.length,0);let saved;
  const {POST}=load('src/app/api/admin/members/import/route.ts',{
    'next/server':{NextResponse:{json:(body,options)=>Response.json(body,options)}},
    '@/lib/auth':{getAdminSession:async()=>({supabase:{rpc:async(_name,args)=>{saved=args.import_rows;return {data:1,error:null};}}})},
    '@/lib/supabase/admin':{createSupabaseServiceClient:()=>({})},
    '@/lib/member-roster-activation':{provisionRosterAccounts:async()=>({created:0,existing:1,needsEmail:0,failed:0})},
  });
  const response=await POST(new Request('https://portal.example/api/admin/members/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:prepared.records})}));
  assert.equal(response.status,200);assert.equal(saved[0].full_name,fullName);
});
test('database imports and profile setup preserve full long names and authorization',async()=>{
  const db=new PGlite();const sql=name=>readFileSync(new URL(`../supabase/migrations/${name}`,import.meta.url),'utf8').replace(/^\uFEFF/,'');
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as $$select '00000000-0000-4000-8000-000000000001'::uuid$$;
      create function public.is_admin() returns boolean language sql stable as $$select true$$;`);
    await db.exec(sql('20270213000000_member_profiles_and_verification.sql'));
    await db.exec(sql('20270228000000_member_roster_claims.sql'));
    await db.exec(`insert into auth.users values('00000000-0000-4000-8000-000000000001','member@example.com',now(),'{"account_type":"member","pcn_number":"PCN999"}')`);
    assert.equal((await db.query('select public.import_member_registry_2026($1::jsonb) as saved',[JSON.stringify([row])])).rows[0].saved,0);
    await db.exec(sql('20270409000000_preserve_full_member_names.sql'));
    assert.equal((await db.query('select public.import_member_registry_2026($1::jsonb) as saved',[JSON.stringify([row])])).rows[0].saved,1);
    assert.equal((await db.query('select full_name from public.member_registry_2026')).rows[0].full_name,fullName);
    await db.query('select public.claim_my_roster_account()');
    const profile=(await db.query('select first_name,middle_names,surname from public.member_profiles')).rows[0];
    assert.equal(profile.first_name,first);assert.equal(profile.middle_names,middle);assert.equal(profile.surname,surname);
    await db.exec('create or replace function public.is_admin() returns boolean language sql stable as $$select false$$');
    await assert.rejects(()=>db.query('select public.import_member_registry_2026($1::jsonb)',[JSON.stringify([row])]),error=>error.code==='42501');
    await db.exec("update auth.users set email='other@example.com'");
    await assert.rejects(()=>db.query('select public.claim_my_roster_account()'),/Use the email address/);
  }finally{await db.close();}
});
