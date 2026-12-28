import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

const origin = "https://portal.example";
function setup({ user = { id: "signed-in-user", email: "Member@Example.com", email_confirmed_at: "2026-12-01" }, existing = null } = {}) {
  let profile = existing;
  const calls = [];
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL("../src/app/api/member/profile/setup/route.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mocks = {
    "next/server": { NextResponse: { json: (body, options) => Response.json(body, options) } },
    "@/lib/member-auth": { getMemberSession: async () => user ? { user } : null },
    "@/lib/supabase/admin": { createSupabaseServiceClient: () => ({ from(table) {
      assert.equal(table, "member_profiles");
      return { async upsert(row, options) {
        calls.push({ row, options });
        if (!profile || !options.ignoreDuplicates) profile = row;
        return { error: null };
      } };
    } }) },
  };
  vm.runInNewContext(code, { exports, URL, console, require: name => {
    if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
    return mocks[name];
  } });
  return { post: exports.POST, calls, profile: () => profile };
}
function request(requestOrigin = origin) {
  return new Request(`${origin}/api/member/profile/setup`, {
    method: "POST", headers: { Origin: requestOrigin, "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: "someone-else", profile_status: "active" }),
  });
}

test("membership setup uses the signed-in identity and creates an incomplete profile", async () => {
  const { post, calls } = setup();
  const response = await post(request());
  assert.equal(response.status, 200);
  assert.equal(calls[0].row.user_id, "signed-in-user");
  assert.equal(calls[0].row.account_email, "member@example.com");
  assert.equal(calls[0].row.profile_status, "incomplete");
  assert.equal(calls[0].options.onConflict, "user_id");
  assert.equal(calls[0].options.ignoreDuplicates, true);
});

test("membership setup preserves existing profile and review status", async () => {
  const existing = { user_id: "signed-in-user", profile_status: "suspended", review_message: "Contact Secretariat" };
  const { post, profile } = setup({ existing });
  await post(request());
  assert.equal(profile(), existing);
});

test("membership setup rejects signed-out, unconfirmed and cross-origin requests without writes", async () => {
  for (const [options, requestOrigin, status] of [
    [{ user: null }, origin, 401],
    [{ user: { id: "user", email: "user@example.com" } }, origin, 403],
    [{}, "https://other.example", 403],
  ]) {
    const { post, calls } = setup(options);
    assert.equal((await post(request(requestOrigin))).status, status);
    assert.equal(calls.length, 0);
  }
});
