import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function nodes(node){if(node==null||typeof node!=='object')return [];if(Array.isArray(node))return node.flatMap(nodes);return [node,...nodes(node.props?.children)];}
function text(node){if(node==null)return '';if(Array.isArray(node))return node.map(text).join('');return typeof node==='object'?text(node.props?.children):String(node);}
function setup(){
 let cursor=0;const pendingEffects=[];const cleanups=new Map();const slots=[];const exports={};const timers=new Map();let timerId=0;
 const style={overflow:'auto'};const actions={shown:0,closed:0,focused:0};
 vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../src/components/events/cec-registration-modal.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,setTimeout(callback,delay){const id=++timerId;timers.set(id,{callback,delay});return id;},clearTimeout(id){timers.delete(id);},document:{body:{style}},require:name=>{
  if(name==='react')return {
   useState(initial){const i=cursor++;if(!(i in slots))slots[i]=initial;return [slots[i],value=>{slots[i]=value;}];},
   useRef(initial){const i=cursor++;return slots[i]??(slots[i]={current:initial});},
   useId(){return `cec-${cursor++}`;},
   useEffect(effect,deps){const i=cursor++;if(!slots[i]||deps.some((value,index)=>value!==slots[i][index])){slots[i]=deps;pendingEffects.push({i,effect});}},
  };
  if(name==='next/link')return {default:'link'};
  if(name==='next/image')return {default:'img'};
  if(name==='@/lib/site')return {cec2027:{title:'Innovate, Lead, Grow',theme:'Building a Profitable and Patient-Centred Pharmacy in a Digital Age',dates:'March 16-18, 2027',venue:'10 Degrees Events Centre, Oregun, Lagos',registrationHref:'/member/events'}};
  return require(name);
 }});
 return {style,actions,timers,render(props={}){cursor=0;const tree=exports.CecRegistrationModal(props);for(const node of nodes(tree)){if(node.type==='dialog')node.props.ref.current={showModal(){actions.shown++;},close(){actions.closed++;}};else if(node.type==='button'&&node.props['aria-haspopup']==='dialog')node.props.ref.current={focus(){actions.focused++;}};}return tree;},commit(){for(const {i,effect} of pendingEffects.splice(0)){cleanups.get(i)?.();cleanups.set(i,effect());}}};
}
test('CEC trigger opens conference details and continues to the existing registration flow',()=>{
 const app=setup();let tree=app.render();app.commit();assert.equal(nodes(tree).some(node=>node.type==='dialog'),false);
 nodes(tree).find(node=>node.props?.['aria-haspopup']==='dialog').props.onClick();tree=app.render();app.commit();
 const dialog=nodes(tree).find(node=>node.type==='dialog');assert.ok(dialog);assert.ok(nodes(dialog).some(node=>node.props.id===dialog.props['aria-labelledby']));
 assert.equal(nodes(tree).find(node=>node.type==='img').props.src,'/cec-2027.jpeg');assert.doesNotMatch(text(tree),/Sign in|account|Maybe later/);
 const continuation=nodes(tree).find(node=>node.type==='link');assert.equal(continuation.props.href,'/conference');assert.equal(nodes(tree).some(node=>node.type==='form'),false);
});
test('modal locks page scrolling, ignores content clicks and closes on Escape with focus restored',()=>{
 const app=setup();let tree=app.render();app.commit();nodes(tree).find(node=>node.props?.['aria-haspopup']==='dialog').props.onClick();tree=app.render();app.commit();assert.equal(app.style.overflow,'hidden');assert.equal(app.actions.shown,1);
 let dialog=nodes(tree).find(node=>node.type==='dialog');dialog.props.onClick({target:{},currentTarget:{}});tree=app.render();assert.ok(nodes(tree).some(node=>node.type==='dialog'));
 let prevented=false;dialog.props.onCancel({preventDefault(){prevented=true;}});tree=app.render();app.commit();assert.equal(prevented,true);assert.equal(app.actions.closed,1);assert.ok(app.actions.focused>0);assert.equal(app.style.overflow,'auto');assert.equal(nodes(tree).some(node=>node.type==='dialog'),false);
});

test('homepage popup opens after ten seconds and manual opening cancels the timer',()=>{
 const app=setup();let tree=app.render({autoOpen:true});app.commit();
 assert.equal(nodes(tree).some(node=>node.type==='dialog'),false);
 const timer=[...app.timers.values()][0];assert.equal(timer.delay,10000);
 timer.callback();tree=app.render({autoOpen:true});app.commit();assert.ok(nodes(tree).some(node=>node.type==='dialog'));
 const manual=setup();tree=manual.render({autoOpen:true});manual.commit();
 nodes(tree).find(node=>node.props?.['aria-haspopup']==='dialog').props.onClick();assert.equal(manual.timers.size,0);
});
