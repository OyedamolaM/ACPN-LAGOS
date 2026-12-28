import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function setup(result, props = {}, component = 'join'){
  let cursor=0;const states=[];const calls=[];const routes=[];const exports={};
  const source=ts.transpileModule(readFileSync(new URL(`../src/components/member/${component === 'login' ? 'member-auth-form' : 'member-activation-form'}.tsx`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(source,{exports,fetch:async(_url,options)=>{calls.push(JSON.parse(options.body));return {ok:!result.error,json:async()=>result};},require(name){
    if(name==='react')return {useEffect(){},useState(initial){const index=cursor++;if(!(index in states))states[index]=typeof initial==='function'?initial():initial;return [states[index],value=>{states[index]=typeof value==='function'?value(states[index]):value;}];}};
    if(name==='next/link')return ()=>null;
    if(name==='@/components/acpn-logo')return {AcpnLogo:()=>null};
    if(name==='next/navigation')return {useRouter:()=>({push(route){routes.push(route);},replace(route){routes.push(route);},refresh(){}})};
    if(name==='@/components/password-input')return {PasswordInput:()=>null};
    if(name==='@/lib/supabase/browser')return {createSupabaseBrowserClient:()=>({})};
    if(name==='@/lib/member-profile-completion')return {isMemberProfileComplete:()=>false};
    return require(name);
  }});
  return {calls,routes,render(){cursor=0;return component === 'login' ? exports.MemberAuthForm(props) : exports.MemberActivationForm({initialIdentifier:'PCN123',...props});}};
}
function nodes(node){if(node==null||typeof node==='boolean')return [];if(Array.isArray(node))return node.flatMap(nodes);if(typeof node!=='object')return [];return [node,...nodes(node.props?.children)];}
function text(node){if(node==null||typeof node==='boolean')return '';if(Array.isArray(node))return node.map(text).join('');return typeof node==='object'?text(node.props?.children):String(node);}
test('unmatched PCN shows explicit failure and alternatives before the email signup form',async()=>{
  const app=setup({next:'email',found:false,message:'Try another identifier'});
  let tree=app.render();await nodes(tree).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});
  tree=app.render();assert.match(text(tree),/couldn't find a member record with that pcn number/i);
  assert.match(text(tree),/Try email address/);assert.match(text(tree),/Try phone number/);
  assert.doesNotMatch(text(tree),/Verify email and continue/);
  assert.equal(nodes(tree).filter(node=>node.type==='input').length,0);
  nodes(tree).find(node=>node.type==='button'&&text(node)==='Register afresh').props.onClick();
  tree=app.render();assert.match(text(tree),/Your email address/);assert.match(text(tree),/Verify email and continue/);
  assert.equal(app.calls.length,1);assert.equal(app.calls[0].email,undefined);
});
test('trying an alternative returns to lookup without asking for signup email',async()=>{
  const app=setup({next:'email',found:false});let tree=app.render();await nodes(tree).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});
  tree=app.render();nodes(tree).find(node=>node.type==='button'&&text(node)==='Try phone number').props.onClick();
  tree=app.render();assert.match(text(tree),/Find your record using/);assert.equal(nodes(tree).find(node=>node.type==='input').props.type,'tel');assert.doesNotMatch(text(tree),/Verify email and continue/);
});
test('a found record without email is distinguished from an unmatched PCN',async()=>{
  const app=setup({next:'email',found:true});let tree=app.render();await nodes(tree).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});
  tree=app.render();assert.match(text(tree),/found your record, but it needs an email/);assert.doesNotMatch(text(tree),/couldn't find/);
});

test('forgot password clearly reports missing email and suggests PCN and phone',async()=>{
  const app=setup({next:'email',found:false},{mode:'recovery',initialIdentifier:'missing@example.com',initialKind:'email'});
  let tree=app.render();await nodes(tree).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});
  tree=app.render();assert.match(text(tree),/No account was found with that email address/);
  assert.match(text(tree),/Try pcn number/);assert.match(text(tree),/Try phone number/);assert.match(text(tree),/Register afresh/);
  assert.equal(nodes(tree).find(node=>node.props?.role==='alert').props.className.includes('text-[#9f422e]'),true);
  assert.doesNotMatch(text(tree),/activat/i);
});
test('sign-in defaults to PCN and offers email then phone with the right input type',()=>{
  const app=setup({}, {}, 'login');let tree=app.render();
  const tabs=nodes(tree).filter(node=>node.type==='button'&&typeof node.props['aria-pressed']==='boolean');
  assert.deepEqual(tabs.map(text),['PCN','Email','Phone']);assert.equal(tabs[0].props['aria-pressed'],true);
  tabs[2].props.onClick();tree=app.render();assert.equal(nodes(tree).find(node=>node.type==='input').props.type,'tel');
  assert.match(text(tree),/Forgot password\?/);assert.match(text(tree),/Register afresh/);assert.doesNotMatch(text(tree),/activat/i);
});
test('registration defaults to PCN with email and phone alternatives in order',()=>{
  const app=setup({}, {initialIdentifier:''});const tree=app.render();
  const tabs=nodes(tree).filter(node=>node.type==='button'&&typeof node.props['aria-pressed']==='boolean');
  assert.deepEqual(tabs.map(text),['PCN','Email','Phone']);assert.equal(tabs[0].props['aria-pressed'],true);
});

test('incorrect or missing sign-in details stay on sign-in and offer other identifiers',async()=>{
  for(const reason of ['not_found','incorrect','unfinished']){
    const app=setup({error:reason==='unfinished'?'Your registration is not complete.':'The sign-in details are incorrect.',reason}, {}, 'login');
    let tree=app.render();await nodes(tree).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});
    tree=app.render();assert.equal(app.routes.length,0);assert.match(text(tree),/Try email address/);assert.match(text(tree),/Try phone number/);
    assert.equal(nodes(tree).find(node=>node.props?.role==='alert')!==undefined,true);
    assert.equal(text(tree).includes('Complete your registration'),reason==='unfinished');
    nodes(tree).find(node=>node.type==='button'&&text(node)==='Try email address').props.onClick();tree=app.render();
    assert.equal(nodes(tree).find(node=>node.type==='input').props.type,'email');
    assert.equal(app.calls.length,1);assert.equal(app.routes.length,0);
  }
});
test('register afresh is suggested after PCN, email and phone all fail to match',async()=>{
  const app=setup({error:'No account matched those details.',reason:'not_found'}, {}, 'login');
  for(const option of ['PCN','Email','Phone']) {
    let tree=app.render();nodes(tree).find(node=>node.type==='button'&&text(node)===option).props.onClick();tree=app.render();
    await nodes(tree).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});
  }
  const tree=app.render();assert.match(text(tree),/Still no match\? Register afresh/);assert.equal(app.routes.length,0);
});
