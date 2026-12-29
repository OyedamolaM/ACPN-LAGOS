import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function compile(path,mocks,globals={}){
 const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../${path}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,...globals,require:name=>name in mocks?mocks[name]:require(name)});return exports;
}
function nodes(node){if(!node||typeof node!=='object')return [];if(Array.isArray(node))return node.flatMap(nodes);return [node,...nodes(node.props?.children)];}
function text(node){if(node==null)return '';if(Array.isArray(node))return node.map(text).join('');return typeof node==='object'?text(node.props?.children):String(node);}
function hookHarness(){
 let state=null,pendingEffect=null,lastDeps=null,cleanup=null;const timers=new Map();let next=0;
 const react={useState:()=>[state,value=>{state=value;}],useEffect:(effect,deps)=>{if(!lastDeps||deps.some((value,index)=>value!==lastDeps[index])){pendingEffect=effect;lastDeps=deps;}}};
 const {useDirectoryPage}=compile('src/components/ui/use-directory-page.ts',{react},{window:{setTimeout:(callback,delay)=>{assert.equal(delay,300);timers.set(++next,callback);return next;},clearTimeout:id=>timers.delete(id)}});
 return {render(fetch){const result=useDirectoryPage(fetch,'Search failed');if(pendingEffect){cleanup?.();cleanup=pendingEffect();pendingEffect=null;}return result;},run(){const callbacks=[...timers.values()];timers.clear();return callbacks.map(callback=>callback());},unmount(){cleanup?.();}};
}
test('typing again within the debounce window cancels the earlier directory query',async()=>{
 const app=hookHarness();let oldCalls=0,newCalls=0;
 const old=async()=>{oldCalls++;return {rows:['old'],hasMore:true};};const current=async()=>{newCalls++;return {rows:['new'],hasMore:false};};
 app.render(old);app.render(current);await Promise.all(app.run());assert.equal(oldCalls,0);assert.equal(newCalls,1);assert.equal(app.render(current).rows[0],'new');app.unmount();
});
test('a slow older query cannot replace newer search results',async()=>{
 const app=hookHarness();let finish;
 const old=()=>new Promise(resolve=>{finish=resolve;});const current=async()=>({rows:['current'],hasMore:false});
 app.render(old);const oldWork=app.run();assert.equal(app.render(current).busy,true);await Promise.all(app.run());
 finish({rows:['outdated'],hasMore:true});await Promise.all(oldWork);assert.equal(app.render(current).rows[0],'current');assert.equal(app.render(current).hasMore,false);app.unmount();
});
test('search failures clear old results and stop pagination',async()=>{
 const app=hookHarness();const failed=async()=>{throw Error('database failure');};app.render(failed);await Promise.all(app.run());const result=app.render(failed);assert.equal(result.error,'Search failed');assert.equal(result.rows.length,0);assert.equal(result.hasMore,false);app.unmount();
});
test('membership directory opens member details, pages and resets to the first page on search',async()=>{
 let cursor=0;const states=[];let fetchPage;const requests=[];
 const row={full_name:'Complete Member Name',premise_name:'Example Pharmacy',zone:'IKEJA',address:'Example Road',pcn:'PCN1',phone:'08012345678',email:'member@example.com'};
 const {MembersDirectory}=compile('src/components/member/members-directory.tsx',{
  react:{useState:initial=>{const index=cursor++;if(!(index in states))states[index]=initial;return [states[index],value=>{states[index]=typeof value==='function'?value(states[index]):value;}];},useCallback:fn=>fn},
  '@/components/ui/directory-details':{DirectoryDetails:'details-popup'},
  '@/components/ui/use-directory-page':{useDirectoryPage:fetch=>{fetchPage=fetch;return {rows:[row],hasMore:true,busy:false,error:''};}},
  '@/lib/supabase/browser':{createSupabaseBrowserClient:()=>({rpc:async(_name,args)=>{requests.push(args);return {data:[row],error:null};}})},
 });
 const render=()=>{cursor=0;return MembersDirectory();};let tree=render();nodes(tree).find(n=>n.type==='button'&&text(n).includes('View member details')).props.onClick();tree=render();
 const modal=nodes(tree).find(n=>n.type==='details-popup');assert.equal(modal.props.name,row.full_name);assert.ok(modal.props.fields.some(([label,value])=>label==='Email'&&value===row.email));modal.props.onClose();
 tree=render();nodes(tree).find(n=>n.type==='button'&&text(n)==='Next').props.onClick();render();await fetchPage();assert.equal(requests.at(-1).page_offset,50);
 tree=render();nodes(tree).find(n=>n.type==='input').props.onChange({target:{value:'Other'}});render();await fetchPage();assert.equal(requests.at(-1).page_offset,0);assert.equal(requests.at(-1).term,'Other');
});
test('imported pharmacy popup preserves the Excel superintendent without guessing an owner',async()=>{
 let cursor=0;const states=[];let effect;const queried=[];
 const {PharmacyDetailsDialog}=compile('src/components/admin/pharmacy-details-dialog.tsx',{
  react:{useState:initial=>{const index=cursor++;if(!(index in states))states[index]=initial;return [states[index],value=>{states[index]=value;}];},useEffect:fn=>{effect=fn;}},
  '@/components/ui/auto-dialog':{AutoDialog:'dialog'},'@/components/ui/directory-details':{DetailFields:'fields'},
  '@/lib/supabase/browser':{createSupabaseBrowserClient:()=>({from:table=>{queried.push(table);return {select:()=>({eq:()=>({maybeSingle:async()=>({data:{claimed_user_id:null},error:null})})})};}})},
 });
 const selection={registryKey:'PCN1',name:'Example Pharmacy',memberName:'Excel Superintendent',zone:'IKEJA'};
 const render=()=>{cursor=0;return PharmacyDetailsDialog({selection,onClose(){}});};render();effect();await new Promise(resolve=>setImmediate(resolve));const tree=render();
 assert.match(text(tree),/Superintendent listed in Excel/);assert.match(text(tree),/No linked owner recorded/);assert.deepEqual(queried,['member_registry_2026']);assert.ok(nodes(tree).some(n=>n.type==='fields'&&n.props.fields.some(([label,value])=>label==='Name'&&value==='Excel Superintendent')));
});
