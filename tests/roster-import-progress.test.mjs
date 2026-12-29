import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const compile=path=>ts.transpileModule(readFileSync(new URL(`../${path}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function nodes(node){if(node==null||typeof node!=='object')return [];if(Array.isArray(node))return node.flatMap(nodes);return [node,...nodes(node.props?.children)];}
function text(node){if(node==null)return '';if(Array.isArray(node))return node.map(text).join('');return typeof node==='object'?text(node.props?.children):String(node);}
function setup(fail=false){
 const rowExports={};vm.runInNewContext(compile('src/lib/roster-rows.ts'),{exports:rowExports});
 let cursor=0;const states=[],calls=[],rpcCalls=[];const exports={};
 vm.runInNewContext(compile('src/components/admin/member-registry-import.tsx'),{exports,AbortSignal,fetch:async(_url,options)=>{const body=JSON.parse(options.body);calls.push(body);return {ok:!fail,json:async()=>fail?{error:'Database unavailable'}:{imported:body.rows.length,duplicates:0,records:body.rows.map((row,index)=>({index,registry_key:row.pcn_number}))}};},require:name=>{
  if(name==='react')return {useEffect(){},useMemo:fn=>fn(),useState:initial=>{const index=cursor++;if(!(index in states))states[index]=initial;return [states[index],value=>{states[index]=typeof value==='function'?value(states[index]):value;}];}};
  if(name==='next/navigation')return {useRouter:()=>({refresh(){}})};
  if(name==='@/lib/roster-rows')return rowExports;
  if(name==='@/lib/supabase/browser')return {createSupabaseBrowserClient:()=>({rpc:async(name,args)=>{rpcCalls.push({name,args});return {data:[],error:null};}})};
  return require(name);
 }});
 return {calls,rpcCalls,render(){cursor=0;return exports.MemberRegistryImport();}};
}
async function preview(app){let tree=app.render();nodes(tree).find(node=>node.type==='input'&&node.props.type==='file').props.onChange({target:{files:[{name:'members.csv',size:200,text:async()=> 'PCN,Name,Email,Telephone,Zone,Pharmacy Name\nP1,Full Name,one@example.com,08012345678,IKEJA,First Pharmacy\nP1,Full Name,one@example.com,08012345678,IKEJA,First Pharmacy\n,,invalid email,,,Second Pharmacy'}]}});await new Promise(resolve=>setImmediate(resolve));return app.render();}
test('import displays saved and duplicate totals; incomplete data saves before account preparation',async()=>{
 const app=setup();let tree=await preview(app);const button=nodes(tree).find(node=>node.type==='button'&&text(node).includes('Import rows and save exceptions'));assert.equal(button.props.disabled,false);button.props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=app.render();
 assert.match(text(tree),/Member import complete/);assert.match(text(tree),/2 saved; 1 duplicates skipped/);assert.match(text(tree),/Prepare sign-in accounts \(2\)/);assert.equal(app.calls.length,1);assert.equal(app.calls[0].phase,'records');assert.equal(app.calls[0].rows[1].full_name,'');assert.equal(app.calls[0].rows[1].email,'invalid email');
 const paid=app.rpcCalls.find(call=>call.name==='admin_import_roster_levies');assert.ok(paid);for(const row of paid.args.import_rows){assert.equal(row.membership_year,2026);assert.equal(row.state_paid,true);assert.equal(row.national_paid,true);assert.equal(row.building_levy_paid,true);assert.equal(row.zonal_paid,undefined);}
});
test('failed imports show the stopped stage, confirmed counts and retry instructions',async()=>{
 const app=setup(true);const tree=await preview(app);nodes(tree).find(node=>node.type==='button'&&text(node).includes('Import rows and save exceptions')).props.onClick();await new Promise(resolve=>setImmediate(resolve));const result=app.render();assert.match(text(result),/Import stopped/);assert.match(text(result),/0 records saved/);assert.match(text(result),/Database unavailable/);assert.match(text(result),/Retry this file safely/);assert.ok(nodes(result).some(node=>node.type==='progress'&&node.props.value===0));
});
