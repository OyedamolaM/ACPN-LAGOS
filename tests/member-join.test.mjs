import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const origin = 'https://portal.example';
function load(path, mocks) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(code, { exports, Request, URL, console, process:{env:{SUPABASE_SERVICE_ROLE_KEY:'secret',NEXT_PUBLIC_SUPABASE_URL:origin,NEXT_PUBLIC_SUPABASE_ANON_KEY:'public-key'}}, require(name) {
    if (name === 'next/server') return {NextResponse:{json:(data,options)=>Response.json(data,options),redirect:url=>new Response(null,{status:307,headers:{Location:String(url)}})}};
    if (name in mocks) return mocks[name];
    if (name === '@/lib/messaging/shared') return load('src/lib/messaging/shared.ts', {});
    if (name === '@/lib/member-password-recovery') return {sendMemberPasswordRecovery: async () => 'missing'};
    return require(name);
  }});
  return exports;
}
function setup({rows=[], allowed=true, existing=false, sendError=null, recoveryOutcome='missing'}={}) {
  const calls={created:[],sent:[],activated:[]};
  const user={id:'new-member',app_metadata:{member_signup_pending:true}};
  const service={rpc:async()=>({data:[{allowed}],error:null}),from:()=>({select:()=>({in:(_column,values)=>({limit:async()=>({data:rows.filter(row=>values.includes(row.phone))})}),eq:()=>({limit:async()=>({data:existing?[{user_id:'existing-member'}]:[]})})})}),auth:{admin:{createUser:async payload=>{calls.created.push(payload);return existing?{data:{user:null},error:{code:'email_exists'}}:{data:{user},error:null};},getUserById:async()=>({data:{user:{id:'existing-member',app_metadata:{}}}})}}};
  const server={auth:{signInWithOtp:async payload=>{calls.sent.push(payload);return {error:sendError};}}};
  const {POST}=load('src/app/api/member/join/route.ts',{
    '@/lib/supabase/admin':{createSupabaseServiceClient:()=>service},
    '@/lib/supabase/server':{createSupabaseServerClient:async()=>server},
    '@/lib/member-password-recovery':{sendMemberPasswordRecovery:async()=>recoveryOutcome},
    '@/lib/member-roster-activation':{findActivationRoster:async(_service,input)=>rows.find(row=>row.pcn_number===input||row.email===input)||null},
    '@/lib/messaging/shared':{normalizePhone:value=>value.replace(/^0/,'234').replace(/\D/g,'')},
    '@/app/api/member/activation/route':{POST:async request=>{calls.activated.push(await request.json());return Response.json({message:'sent'});}},
  });
  return {calls, post:async(body,requestOrigin=origin)=>POST(new Request(`${origin}/api/member/join`,{method:'POST',headers:{Origin:requestOrigin,'Content-Type':'application/json'},body:JSON.stringify(body)}))};
}
test('unmatched PCN offers new email signup without creating an account',async()=>{
  const s=setup(); const response=await s.post({kind:'pcn',identifier:'PCN123'});
  assert.equal((await response.json()).next,'email'); assert.equal(s.calls.created.length,0);
});
test('PCN and local phone use the existing roster activation recipient',async()=>{
  for(const input of [{kind:'pcn',identifier:'PCN123'},{kind:'phone',identifier:'08012345678'}]) {
    const s=setup({rows:[{pcn_number:'PCN123',email:'registered@example.com',phone:'2348012345678'}]});
    const response=await s.post(input);assert.equal((await response.json()).next,'sent');
    assert.equal(s.calls.activated[0].identifier,'PCN123');assert.equal(s.calls.created.length,0);
  }
});
test('shared phone suggests another identifier instead of choosing a member',async()=>{
  const s=setup({rows:[{phone:'2348012345678'},{phone:'2348012345678'}]});
  assert.equal((await (await s.post({kind:'phone',identifier:'08012345678'})).json()).next,'retry');
  assert.equal(s.calls.sent.length,0);
});
test('missing-email roster permits a verified new application without claiming the PCN',async()=>{
  const s=setup({rows:[{pcn_number:'PCN123',email:''}]});
  const response=await s.post({kind:'pcn',identifier:'PCN123',email:'new@example.com'});
  assert.equal((await response.json()).next,'sent');const account=s.calls.created[0];
  assert.equal(account.email_confirm,false);assert.equal(account.user_metadata.account_type,'member');
  assert.equal(account.user_metadata.pcn_number,undefined);assert.equal(account.app_metadata.imported_roster_pcn,undefined);
  assert.equal(account.app_metadata.member_signup_pending,true);assert.ok(account.password.length>=48);
  assert.equal(s.calls.sent[0].options.shouldCreateUser,false);
});
test('existing account is preserved and directed to password sign-in',async()=>{
  const s=setup({existing:true});const response=await s.post({kind:'email',identifier:'existing@example.com',email:'existing@example.com'});
  assert.equal((await response.json()).next,'signin');assert.equal(s.calls.sent.length,0);
});
test('foreign origin and rate limits stop lookup and provisioning',async()=>{
  const s=setup();assert.equal((await s.post({kind:'pcn',identifier:'PCN123'},'https://other.example')).status,403);
  const limited=setup({allowed:false});assert.equal((await limited.post({kind:'pcn',identifier:'PCN123',email:'new@example.com'})).status,429);
  assert.equal(limited.calls.created.length,0);
});
test('mail delivery failure does not report success',async()=>{
  const s=setup({sendError:{code:'mail_failed'}});assert.equal((await s.post({kind:'email',identifier:'new@example.com',email:'new@example.com'})).status,503);
});
test('fresh signup callback requires verified email and sends user to password setup',async()=>{
  for(const confirmed of [true,false]) {
    let signedOut=false;
    const {GET}=load('src/app/member/activate/confirm/route.ts',{
      '@/lib/supabase/server':{createSupabaseServerClient:async()=>({auth:{exchangeCodeForSession:async()=>({error:null}),getUser:async()=>({data:{user:{email:'new@example.com',email_confirmed_at:confirmed?'2026-12-28':null,app_metadata:{member_signup_pending:true}}}}),signOut:async()=>{signedOut=true;}},rpc:async()=>({data:true,error:null})})},
      '@/lib/supabase/admin':{createSupabaseServiceClient:()=>{throw new Error('Fresh signup must not claim a roster record');}},
      '@/lib/member-roster-activation':{findActivationRoster:()=>{throw new Error('Fresh signup must not claim a roster record');}},
    });
    const response=await GET(new Request(`${origin}/member/activate/confirm?code=test`));
    assert.match(response.headers.get('Location'),confirmed?/change-password/:/error=verification/);assert.equal(signedOut,!confirmed);
  }
});


test('member sign-in explains unfinished registrations without redirecting password failures',async()=>{
  for(const pending of [true,false]) {
    const {POST}=load('src/app/api/member/login/route.ts',{
      '@supabase/ssr':{createServerClient:()=>({auth:{signInWithPassword:async()=>({error:{code:'invalid_credentials'}})}})},
      'next/headers':{cookies:async()=>({getAll:()=>[],set:()=>{}})},
      '@/lib/supabase/admin': {
        createSupabaseServiceClient: () => ({
          rpc: async () => ({data:[{allowed:true}]}),
          from: () => ({select: () => ({eq: () => ({limit: async () => ({data:[{user_id:'member'}]})})})}),
          auth: {admin: {getUserById: async () => ({data:{user:{app_metadata:{member_signup_pending:pending}}}})}},
        }),
      },
    });
    // The environment must include the public connection settings for this route.
    const response=await POST(new Request(`${origin}/api/member/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier:'member@example.com',password:'wrong-password'})}));
    assert.equal(response.status,401);const result=await response.json();assert.equal(result.reason,pending?'unfinished':'incorrect');assert.equal(result.next,undefined);
  }
});


test('recovery intent resets existing accounts without creating another account',async()=>{
  const s=setup({recoveryOutcome:'sent'});
  const response=await s.post({kind:'email',identifier:'existing@example.com',intent:'recovery'});
  assert.equal((await response.json()).next,'sent');assert.equal(s.calls.created.length,0);assert.equal(s.calls.activated.length,0);
});
test('recovery intent activates imported accounts and offers alternatives for missing accounts',async()=>{
  const imported=setup({rows:[{pcn_number:'PCN123',email:'imported@example.com'}],recoveryOutcome:'missing'});
  const response=await imported.post({kind:'pcn',identifier:'PCN123',intent:'recovery'});
  assert.equal((await response.json()).message,'sent');assert.equal(imported.calls.activated.length,1);assert.equal(imported.calls.created.length,0);
  const missing=setup();const result=await (await missing.post({kind:'email',identifier:'missing@example.com',intent:'recovery'})).json();
  assert.equal(result.next,'email');assert.equal(result.found,false);assert.equal(missing.calls.created.length,0);
});

test('phone sign-in normalizes local numbers and refuses ambiguous matches',async()=>{
  for(const duplicate of [false,true]) {
    let signedInEmail;let variants;
    const {POST}=load('src/app/api/member/login/route.ts',{
      '@supabase/ssr':{createServerClient:()=>({auth:{signInWithPassword:async payload=>{signedInEmail=payload.email;return {error:null};}}})},
      'next/headers':{cookies:async()=>({getAll:()=>[],set:()=>{}})},
      '@/lib/supabase/admin':{createSupabaseServiceClient:()=>({
        rpc:async()=>({data:[{allowed:true}]}),
        from:()=>({select:()=>({in:(_column,values)=>{variants=values;return {limit:async()=>({data:duplicate?[{account_email:'one@example.com'},{account_email:'two@example.com'}]:[{account_email:'member@example.com'}]})};}})}),
      })},
    });
    const response=await POST(new Request(`${origin}/api/member/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'phone',identifier:'08012345678',password:'valid-password'})}));
    assert.ok(variants.includes('2348012345678'));assert.ok(variants.includes('08012345678'));
    assert.equal(response.status,duplicate?401:200);assert.equal(signedInEmail,duplicate?undefined:'member@example.com');
  }
});
