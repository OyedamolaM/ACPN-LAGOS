import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const exports={};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../src/lib/imported-roster-report.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports});
const {importedPharmacyRows,rosterZoneStatistics,readReportRows}=exports;
const roster=[{pcn_number:'PCN1',full_name:'Long full member name',premise_name:'First Pharmacy; Second Pharmacy',zone:'IKORODU',email:'member@example.com',phone:'08012345678',claimed_user_id:null},{pcn_number:'PCN2',full_name:'Another member',premise_name:'First Pharmacy',zone:'Not indicated',email:'',phone:'',claimed_user_id:null}];
test('existing roster fallback preserves every pharmacy and its zone without requiring an account',()=>{
 const rows=importedPharmacyRows(roster,[{pcn_number:'PCN1',premise_name:'First Pharmacy'},{pcn_number:'PCN1',premise_name:'Third Pharmacy'}]);
 assert.equal(rows.length,4);assert.equal(rows.filter(row=>row.premise_name==='First Pharmacy').length,2);
 assert.equal(rows.find(row=>row.premise_name==='Third Pharmacy').zone,'IKORODU');
});
test('provisioned accounts are not counted twice and missing zones are not invented',()=>{
 const profiles=[{user_id:'user1',pcn_number:'',zone:'',account_email:'member@example.com'}];
 let result=rosterZoneStatistics(roster,profiles);assert.equal(result.total_members,2);
 assert.ok(result.by_zone.some(row=>row.zone==='Not indicated'&&row.total===1));
 profiles[0].pcn_number='PCN1';profiles[0].zone='IKEJA';result=rosterZoneStatistics(roster,profiles);
 assert.ok(result.by_zone.some(row=>row.zone==='IKEJA'&&row.total===1));assert.equal(result.total_members,2);
});
test('fallback reads past the database default 1000-row limit in a stable order',async()=>{
 const calls=[];const fake={from:table=>({select:columns=>{const builder={order:key=>{calls.push(['order',key]);return builder;},range:async(start,end)=>{calls.push([table,columns,start,end]);return {data:Array.from({length:start===0?1000:7},(_,id)=>({id:start+id})),error:null};}};return builder;}})};
 const rows=await readReportRows(fake,'roster','id','record_key,membership_year');assert.equal(rows.length,1007);assert.equal(rows[1006].id,1006);
 assert.ok(calls.some(row=>row[0]==='order'&&row[1]==='membership_year'));
});
