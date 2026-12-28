import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const origin='https://portal.example';
function load(path,mocks={}){
  const exports={};const code=ts.transpileModule(readFileSync(new URL(`../${path}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  vm.runInNewContext(code,{exports,URL,require(name){
    if(name==='server-only')return {};
    if(name==='next/server')return {NextResponse:{redirect:url=>new Response(null,{status:307,headers:{Location:String(url)}})}};
    if(name in mocks)return mocks[name];return require(name);
  }});return exports;
}
test('recovery sends established accounts to reset, unfinished signups to verification and imported accounts to activation',async()=>{
  const {sendMemberPasswordRecovery}=load('src/lib/member-password-recovery.ts');
  for(const [metadata,expected] of [[{},'reset'],[{member_signup_pending:true},'otp'],[{roster_activation_pending:true},'otp']]){
    const calls=[];const user={email:'actual-account@example.com',email_confirmed_at:'2026-12-28',app_metadata:metadata};
    const service={from:()=>({select:()=>({eq:()=>({limit:async()=>({data:[{user_id:'member'}]})})})}),auth:{admin:{getUserById:async()=>({data:{user}})}}};
    const auth={resetPasswordForEmail:async(...args)=>{calls.push(['reset',...args]);return {};},signInWithOtp:async payload=>{calls.push(['otp',payload]);return {};}};
    const result=await sendMemberPasswordRecovery(service,{auth},'lookup@example.com',origin);
    if(expected==='reset'){assert.equal(result,'sent');assert.equal(calls[0][1],user.email);assert.equal(calls[0][2].redirectTo,`${origin}/member/reset-password/confirm`);}
    else{assert.equal(result,'sent');assert.equal(calls[0][1].email,user.email);assert.equal(calls[0][1].options.shouldCreateUser,false);assert.equal(calls[0][1].options.emailRedirectTo,`${origin}/member/activate/confirm`);}
  }
});
test('missing or ambiguous recovery account sends no email',async()=>{
  const {sendMemberPasswordRecovery}=load('src/lib/member-password-recovery.ts');
  for(const profiles of [[],[{user_id:'one'},{user_id:'two'}]]){
    const service={from:()=>({select:()=>({eq:()=>({limit:async()=>({data:profiles})})})})};
    assert.equal(await sendMemberPasswordRecovery(service,{},'member@example.com',origin),'missing');
  }
});
test('recovery email failures are surfaced',async()=>{
  const {sendMemberPasswordRecovery}=load('src/lib/member-password-recovery.ts');
  const service={from:()=>({select:()=>({eq:()=>({limit:async()=>({data:[{user_id:'member'}]})})})}),auth:{admin:{getUserById:async()=>({data:{user:{email:'member@example.com',email_confirmed_at:'2026-12-28',app_metadata:{}}}})}}};
  await assert.rejects(()=>sendMemberPasswordRecovery(service,{auth:{resetPasswordForEmail:async()=>({error:new Error('delivery failed')})}},'member@example.com',origin),/delivery failed/);
});
test('recovery callback verifies codes and email before displaying the password screen',async()=>{
  for(const scenario of ['valid','expired','unconfirmed','first-login','missing-code']){
    let signedOut=false;let exchanges=0;
    const {GET}=load('src/app/member/reset-password/confirm/route.ts',{'@/lib/supabase/server':{createSupabaseServerClient:async()=>({auth:{exchangeCodeForSession:async()=>{exchanges++;return {error:scenario==='expired'?new Error('expired'):null};},getUser:async()=>({data:{user:{email_confirmed_at:scenario==='unconfirmed'?null:'2026-12-28'}}}),signOut:async()=>{signedOut=true;}},rpc:async()=>({data:scenario==='first-login',error:null})})}});
    const response=await GET(new Request(`${origin}/member/reset-password/confirm${scenario==='missing-code'?'':'?code=one-time'}`));
    const location=response.headers.get('Location');
    if(scenario==='valid')assert.match(location,/reset-password\/new/);
    else if(scenario==='first-login')assert.match(location,/change-password/);
    else assert.match(location,/error=verification/);
    if(scenario==='missing-code')assert.equal(exchanges,0);
    if(scenario==='unconfirmed')assert.equal(signedOut,true);
  }
});

test('older unconfirmed accounts receive verification without creating a new account',async()=>{
  const {sendMemberPasswordRecovery}=load('src/lib/member-password-recovery.ts');let recipient;
  const service={from:()=>({select:()=>({eq:()=>({limit:async()=>({data:[{user_id:'member'}]})})})}),auth:{admin:{getUserById:async()=>({data:{user:{email:'member@example.com',email_confirmed_at:null,app_metadata:{}}}})}}};
  const client={auth:{signInWithOtp:async payload=>{recipient=payload;return {};}}};
  assert.equal(await sendMemberPasswordRecovery(service,client,'member@example.com',origin),'sent');
  assert.equal(recipient.email,'member@example.com');assert.equal(recipient.options.shouldCreateUser,false);
  assert.equal(recipient.options.emailRedirectTo,`${origin}/member/reset-password/confirm`);
});
