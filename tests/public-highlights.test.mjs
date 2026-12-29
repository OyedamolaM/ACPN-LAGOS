import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
function load(failing='') {
  const calls=[];
  const exports={};
  const records={public_events:[{id:'event-1',title:'Public CPD'}],public_jobs:[{id:'job-1',title:'Pharmacist vacancy',pharmacy_name:'Test Pharmacy',zone:'Ikeja',job_type:'full_time',closing_date:'2027-01-31'}],market_listings:[{id:'product-1',title:'Approved product',details:'Product details',price_kobo:250000,image_url:''}]};
  const code=ts.transpileModule(readFileSync(new URL('../src/components/public/public-highlights.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(code,{exports,Intl,require(name){
    if(name==='next/link')return {default:({href,children,...props})=>require('react').createElement('a',{href,...props},children)};
    if(name==='@/components/site-chrome')return {Heading:({title})=>require('react').createElement('h2',null,title)};
    if(name==='@/components/events/event-card')return {EventCard:({event})=>require('react').createElement('a',{href:`/events/${event.id}`},event.title)};
    if(name==='@/lib/supabase/server')return {createSupabaseServerClient:async()=>({rpc:async method=>{calls.push(method);return {data:records[method],error:method===failing?{message:'Unavailable'}:null};}})};
    return require(name);
  }});
  return {render:async()=>renderToStaticMarkup(await exports.PublicHighlights()),calls};
}
test('homepage loads public RPCs without requiring a member session and links to public details',async()=>{
  const {render,calls}=load();const html=await render();
  assert.deepEqual(calls,['public_events','public_jobs','market_listings']);
  for(const href of ['/events/event-1','/jobs#job-job-1','/market#product-product-1'])assert.ok(html.includes(href));
  assert.ok(html.includes('Approved product'));assert.ok(!html.includes('/member/'));
});
test('one unavailable public source leaves the other homepage sections usable',async()=>{
  const html=await load('public_jobs').render();
  assert.ok(html.includes('Vacancies are temporarily unavailable.'));
  assert.ok(html.includes('Public CPD'));assert.ok(html.includes('Approved product'));
});
