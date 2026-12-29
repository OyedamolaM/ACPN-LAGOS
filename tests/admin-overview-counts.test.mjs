import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
test('overview counts the imported roster separately from portal profiles and submitted branches',async()=>{
 const counts={member_registry_2026:2326,member_profiles:701,member_pharmacies:1,member_payment_ledger:3000,member_dues_payments:0};
 const exports={};
 vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../src/app/admin/page.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:name=>{
  if(name==='@/lib/auth')return {requireAdmin:async()=>({supabase:{from:table=>({select:()=>({count:counts[table],error:null,eq(){return this;}})})}})};
  if(name==='@/components/admin/pending-approvals')return {PendingApprovals:()=>null};
  if(name==='@/lib/imported-roster-report')return {loadImportedPharmacies:async()=>Array(2173),readReportRows:async()=>[],rosterEmailReadiness:()=>({missingOrInvalid:1739,shared:102,uniqueUsable:654})};
  return require(name);
 }});
 const html=renderToStaticMarkup(await exports.default());
 for(const [label,value] of [['Imported members',2326],['Member portal profiles',701],['Imported pharmacy records',2173],['Registered branches',1],['Recorded paid levies',3000]])assert.match(html,new RegExp(`${label}</p><p[^>]*>${value}</p>`));
});
