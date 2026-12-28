import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

function loadModule(path, mocks, env) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, {
    exports, process: { env }, console: { error() {} },
    require(name) {
      if (name === "server-only") return {};
      if (name in mocks) return mocks[name];
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  return exports;
}

function setup({ setting, user = { id: "member-id" }, allowed = true, passwordChange = false, verified = false, level = "aal1", rpcErrors = {}, userError = null, factorError = null, assuranceError = null } = {}) {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-key" };
  if (setting !== undefined) env.AUTHENTICATOR_REQUIRED = setting;
  const settings = loadModule("src/lib/auth-settings.ts", {}, env);
  const calls = [];
  const supabase = {
    auth: {
      getUser: async () => ({ data: { user }, error: userError }),
      mfa: {
        listFactors: async () => { calls.push("factors"); return { data: { totp: verified ? [{ status: "verified" }] : [] }, error: factorError }; },
        getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: level, nextLevel: "aal2" }, error: assuranceError }),
      },
    },
    rpc: async name => {
      calls.push(name);
      return { data: name === "my_password_change_required" ? passwordChange : allowed, error: rpcErrors[name] ?? null };
    },
  };
  const mocks = {
    "react": { cache: fn => fn },
    "@/lib/auth-settings": settings,
    "@/lib/supabase/server": { createSupabaseServerClient: async () => supabase },
    "@/lib/member-profile-completion": { isMemberProfileComplete: () => true },
    "next/navigation": { redirect: path => { throw new Error(`REDIRECT:${path}`); } },
  };
  return { settings, calls, supabase, login: loadModule("src/lib/admin-login.ts", {}, env), admin: loadModule("src/lib/auth.ts", mocks, env), member: loadModule("src/lib/member-auth.ts", mocks, env) };
}

test("authenticator is required by default, including invalid flag values", async () => {
  for (const setting of [undefined, "true", "FALSE", "", "0"]) {
    const { settings, admin, member } = setup({ setting });
    assert.equal(settings.isAuthenticatorRequired(), true);
    assert.equal(await admin.getAdminSession(), null);
    await assert.rejects(member.requireMemberSession({ allowProfileCompletion: true }), /REDIRECT:\/member\/security/);
  }
});

test("explicit false permits member and admin password-only sessions without MFA calls", async () => {
  const { admin, member, calls } = setup({ setting: "false" });
  assert.ok(await admin.getAdminSession());
  assert.ok(await member.getMemberSession());
  assert.ok(await member.requireMemberSession({ allowProfileCompletion: true }));
  assert.ok(!calls.includes("factors"));
});

test("disabling MFA preserves user, reporting-role and password-change requirements", async () => {
  assert.equal(await setup({ setting: "false", user: null }).admin.getAdminSession(), null);
  assert.equal(await setup({ setting: "false", allowed: false }).admin.getAdminSession(), null);
  assert.equal(await setup({ setting: "false", passwordChange: true }).admin.getAdminSession(), null);
  const { member } = setup({ setting: "false", passwordChange: true });
  await assert.rejects(member.requireMemberSession({ allowProfileCompletion: true }), /REDIRECT:\/member\/change-password/);
});

test("enabled MFA requires verification and permits an aal2 session", async () => {
  assert.equal(await setup({ setting: "true", verified: true }).admin.getAdminSession(), null);
  assert.ok(await setup({ setting: "true", verified: true, level: "aal2" }).admin.getAdminSession());
  const { member } = setup({ setting: "true", verified: true });
  await assert.rejects(member.requireMemberSession({ allowProfileCompletion: true }), /REDIRECT:\/member\/mfa/);
});

test("partner reporting continues to check its own role when MFA is disabled", async () => {
  const { admin, calls } = setup({ setting: "false" });
  assert.ok(await admin.getAdminSession("partner"));
  assert.ok(calls.includes("is_partner_admin"));
});

test("temporary verification failures block access without redirecting a valid session to sign-in", async () => {
  for (const options of [
    { userError: { name: "AuthRetryableFetchError", status: 0 } },
    { rpcErrors: { my_password_change_required: { code: "PGRST202" } } },
    { rpcErrors: { is_admin: { code: "08006" } } },
    { passwordChange: null },
  ]) {
    const { admin } = setup({ setting: "false", ...options });
    assert.equal((await admin.getAdminAccess()).status, "unavailable");
    assert.equal(await admin.getAdminSession(), null);
    await assert.rejects(admin.requireAdmin(), /temporarily unavailable/);
  }
});

test("admin guards route required security steps directly instead of looping through login", async () => {
  await assert.rejects(setup({ setting: "false", passwordChange: true }).admin.requireAdmin(), /REDIRECT:\/member\/change-password\?next=%2Fadmin$/);
  await assert.rejects(setup({ setting: "true" }).admin.requireAdmin(), /REDIRECT:\/member\/security\?setup=1&next=%2Fadmin$/);
  await assert.rejects(setup({ setting: "true", verified: true }).admin.requireAdmin(), /REDIRECT:\/member\/mfa\?next=%2Fadmin$/);
  await assert.rejects(setup({ setting: "false", passwordChange: true }).admin.requireAdmin("partner"), /next=%2Fadmin%2Fpartners$/);
});

test("missing sessions and denied roles retain distinct reasons", async () => {
  await assert.rejects(setup({ setting: "false", user: null }).admin.requireAdmin(), /REDIRECT:\/admin\/login\?error=session/);
  await assert.rejects(setup({ setting: "false", allowed: false }).admin.requireAdmin(), /REDIRECT:\/admin\/login\?error=role/);
});

test("login permission checks do not sign users out when a role check fails", async () => {
  const { login, supabase } = setup({ rpcErrors: { is_admin: { code: "08006" }, is_partner_admin: { code: "08006" } }, allowed: false });
  supabase.auth.signOut = () => assert.fail("Access checks must not sign the user out");
  await assert.rejects(login.getAdminLoginDestination(supabase, false), /couldn't verify your reporting role/);
});

test("a confirmed role denial preserves the member session", async () => {
  const { login, supabase } = setup({ allowed: false });
  supabase.auth.signOut = () => assert.fail("Role denial must not revoke the member session");
  await assert.rejects(login.getAdminLoginDestination(supabase, false), /member sign-in remains active/);
});

test("login stops on failed password or MFA checks rather than entering a redirect loop", async () => {
  for (const options of [
    { rpcErrors: { my_password_change_required: { code: "PGRST202" } } },
    { factorError: { message: "Network unavailable" } },
    { verified: true, assuranceError: { message: "Network unavailable" } },
  ]) {
    const { login, supabase } = setup(options);
    await assert.rejects(login.getAdminLoginDestination(supabase, true), /couldn't/);
  }
});

test("successful admin login honors the authenticator-off setting", async () => {
  const { login, supabase, calls } = setup();
  assert.equal(await login.getAdminLoginDestination(supabase, false), "/admin");
  assert.ok(!calls.includes("factors"));
});

test("the proxy refreshes session cookies on the response and on subsequent server reads", async () => {
  const requestCookies = new Map();
  const request = { cookies: { getAll: () => [...requestCookies].map(([name, value]) => ({ name, value })), set: (name, value) => requestCookies.set(name, value) } };
  const { proxy, config } = loadModule("src/proxy.ts", {
    "@supabase/ssr": { createServerClient: (_url, _key, options) => ({ auth: { getUser: async () => {
      options.cookies.setAll([{ name: "test-session", value: "refreshed", options: { httpOnly: true } }]);
      return { data: { user: { id: "member" } } };
    } } }) },
    "next/server": { NextResponse: { next: () => {
      const written = new Map();
      return { cookies: { set: (name, value) => written.set(name, value), get: name => written.get(name) } };
    } } },
  }, { NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-key" });
  const response = await proxy(request);
  assert.equal(requestCookies.get("test-session"), "refreshed");
  assert.equal(response.cookies.get("test-session"), "refreshed");
  assert.ok(config.matcher.includes("/admin/:path*"));
  assert.ok(config.matcher.includes("/member/:path*"));
});
