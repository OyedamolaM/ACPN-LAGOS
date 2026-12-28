import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const origin = "https://portal.example";
function load(path, mocks = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, {
    exports, URL, console, process: { env: { SUPABASE_SERVICE_ROLE_KEY: "test-server-secret", NEXT_PUBLIC_SUPABASE_URL: origin, NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-public-key" } },
    require(name) {
      if (name === "server-only") return {};
      if (name === "next/server") return { NextResponse: {
        json: (body, options) => Response.json(body, options),
        redirect: url => new Response(null, { status: 307, headers: { Location: String(url) } }),
      } };
      if (name in mocks) return mocks[name];
      if (name === "@/lib/messaging/shared") return load("src/lib/messaging/shared.ts");
      return require(name);
    },
  });
  return exports;
}

const roster = { pcn_number: "PCN123", email: "member@example.com", claimed_user_id: null };
const verifiedUser = {
  id: "imported-user", email: roster.email, email_confirmed_at: "2026-12-28",
  app_metadata: { imported_roster_pcn: roster.pcn_number, roster_activation_pending: true },
  user_metadata: { pcn_number: roster.pcn_number },
};

test("provisioning creates an unconfirmed account with an undisclosed random password", async () => {
  const calls = [];
  const service = {
    from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [roster] }) }) }) }),
    auth: { admin: { createUser: async payload => { calls.push(payload); return { data: { user: { id: "new-user" } }, error: null }; } } },
  };
  const { provisionRosterAccount } = load("src/lib/member-roster-activation.ts");
  assert.equal(await provisionRosterAccount(service, roster), "created");
  assert.equal(calls[0].email_confirm, false);
  assert.equal(calls[0].app_metadata.imported_roster_pcn, "PCN123");
  assert.equal(calls[0].app_metadata.roster_activation_pending, true);
  assert.ok(calls[0].password.length >= 48);
  await provisionRosterAccount(service, roster);
  assert.notEqual(calls[0].password, calls[1].password);
  assert.equal(calls[0].user_metadata.account_type, "member");
});

test("missing/shared emails are not provisioned and existing passwords are never overwritten", async () => {
  let creates = 0;
  const service = {
    from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [roster, { pcn_number: "PCN999" }] }) }) }) }),
    auth: { admin: { createUser: async () => { creates++; return { data: {}, error: { code: "email_exists" } }; } } },
  };
  const { provisionRosterAccount } = load("src/lib/member-roster-activation.ts");
  assert.equal(await provisionRosterAccount(service, { ...roster, email: "" }), "needsEmail");
  assert.equal(await provisionRosterAccount(service, roster), "needsEmail");
  assert.equal(creates, 0);
  service.from = () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [roster] }) }) }) });
  assert.equal(await provisionRosterAccount(service, roster), "existing");
  assert.equal(creates, 1);
  // No updateUserById method exists on this fake: overwriting an existing
  // account would fail the test rather than silently reset its password.
});

test("activation sends only to the roster mailbox and does not establish a session", async () => {
  const sends = [];
  const service = {
    rpc: async () => ({ data: [{ allowed: true }] }),
    from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [{ user_id: verifiedUser.id }] }) }) }) }),
    auth: { admin: { getUserById: async () => ({ data: { user: verifiedUser } }) } },
  };
  const { POST } = load("src/app/api/member/activation/route.ts", {
    "@/lib/supabase/admin": { createSupabaseServiceClient: () => service },
    "@/lib/supabase/server": { createSupabaseServerClient: async () => ({ auth: {
      signInWithOtp: async payload => { sends.push(payload); return { error: null }; },
    } }) },
    "@/lib/member-roster-activation": {
      activationNotice: "Check your registered email", findActivationRoster: async () => roster,
      provisionRosterAccount: async () => "existing",
    },
  });
  const response = await POST(new Request(`${origin}/api/member/activation`, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "PCN123", email: "attacker@example.com", password: "anything" }),
  }));
  assert.equal(response.status, 200);
  assert.equal(sends.length, 1);
  assert.equal(sends[0].email, roster.email);
  assert.equal(sends[0].options.shouldCreateUser, false);
  assert.equal(sends[0].options.emailRedirectTo, `${origin}/member/activate/confirm`);
  assert.equal(response.headers.get("set-cookie"), null);
});

function confirmation({ user = verifiedUser, exchangeError = null, row = roster, required = true } = {}) {
  let signedOut = false;
  const { GET } = load("src/app/member/activate/confirm/route.ts", {
    "@/lib/supabase/server": { createSupabaseServerClient: async () => ({
      auth: {
        exchangeCodeForSession: async () => ({ error: exchangeError }),
        getUser: async () => ({ data: { user } }),
        signOut: async () => { signedOut = true; },
      },
      rpc: async name => { assert.equal(name, "my_password_change_required"); return { data: required }; },
    }) },
    "@/lib/supabase/admin": { createSupabaseServiceClient: () => ({}) },
    "@/lib/member-roster-activation": { findActivationRoster: async () => row },
  });
  return { get: GET, signedOut: () => signedOut };
}

test("email confirmation requires a valid link, verified mailbox and matching trusted roster identity", async () => {
  for (const options of [
    { exchangeError: new Error("Invalid code") },
    { user: { ...verifiedUser, email_confirmed_at: null } },
    { user: { ...verifiedUser, user_metadata: { pcn_number: "PCN999" } } },
    { row: { ...roster, email: "different@example.com" } },
    { row: { ...roster, claimed_user_id: "another-user" } },
    { required: false },
  ]) {
    const flow = confirmation(options);
    const response = await flow.get(new Request(`${origin}/member/activate/confirm?code=test`));
    assert.equal(response.headers.get("location"), `${origin}/member/activate?error=verification`);
    if (!options.exchangeError) assert.equal(flow.signedOut(), true);
  }
});

test("verified activation reaches password selection, not normal portal access", async () => {
  const flow = confirmation();
  const response = await flow.get(new Request(`${origin}/member/activate/confirm?code=test`));
  assert.equal(response.headers.get("location"), `${origin}/member/change-password?next=%2Fmember%2Fprofile`);
  assert.equal(flow.signedOut(), false);
});

function passwordSetup({ user = verifiedUser, claimError = null } = {}) {
  const calls = [];
  const service = {
    from: () => ({ update: () => ({ eq: async () => { calls.push("clear-requirement"); return { error: null }; } }) }),
    auth: { admin: { updateUserById: async () => ({ error: null }) } },
  };
  const { POST } = load("src/app/api/account/first-login-password/route.ts", {
    "@/lib/supabase/server": { createSupabaseServerClient: async () => ({
      auth: {
        getUser: async () => ({ data: { user } }),
        updateUser: async () => { calls.push("set-password"); return { error: null }; },
      },
      rpc: async name => {
        if (name === "my_password_change_required") return { data: true };
        assert.equal(name, "claim_my_roster_account"); calls.push("claim-roster"); return { error: claimError };
      },
    }) },
    "@/lib/supabase/admin": { createSupabaseServiceClient: () => service },
    "@/lib/member-roster-activation": { findActivationRoster: async () => roster },
  });
  return { post: POST, calls };
}
const passwordRequest = () => new Request(`${origin}/api/account/first-login-password`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: "chosen-password", confirm: "chosen-password" }),
});

test("imported account password setup cannot complete before email verification", async () => {
  const flow = passwordSetup({ user: { ...verifiedUser, email_confirmed_at: null } });
  assert.equal((await flow.post(passwordRequest())).status, 403);
  assert.equal(flow.calls.length, 0);
});

test("successful activation saves password and claims roster before clearing setup requirement", async () => {
  const flow = passwordSetup();
  assert.equal((await flow.post(passwordRequest())).status, 200);
  assert.deepEqual(flow.calls, ["set-password", "claim-roster", "clear-requirement"]);
});

test("failed roster claim keeps the mandatory password/setup gate in place", async () => {
  const flow = passwordSetup({ claimError: { message: "Roster is unavailable" } });
  assert.equal((await flow.post(passwordRequest())).status, 503);
  assert.deepEqual(flow.calls, ["set-password", "claim-roster"]);
});

test("an arbitrary password is rejected by the existing password sign-in endpoint", async () => {
  const { POST } = load("src/app/api/member/login/route.ts", {
    "next/headers": { cookies: async () => ({ getAll: () => [], set: () => assert.fail("A failed password must not set a session cookie") }) },
    "@supabase/ssr": { createServerClient: () => ({ auth: { signInWithPassword: async () => ({ error: { message: "Invalid credentials" } }) } }) },
    "@/lib/supabase/admin": { createSupabaseServiceClient: () => ({ rpc: async () => ({ data: [{ allowed: true }] }) }) },
  });
  const response = await POST(new Request(`${origin}/api/member/login`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier: roster.email, password: "any-password" }),
  }));
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("set-cookie"), null);
});
