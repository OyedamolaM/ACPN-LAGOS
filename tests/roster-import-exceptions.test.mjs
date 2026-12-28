import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("exception import fix saves rows, supports retries and preserves admin authorization", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create schema auth;
      create role anon;
      create role authenticated;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('00000000-0000-4000-8000-000000000001');
      create function auth.uid() returns uuid language sql as $$
        select '00000000-0000-4000-8000-000000000001'::uuid
      $$;
      create function public.is_admin() returns boolean language sql as $$ select true $$;
    `);
    await db.exec(readFileSync(new URL("../supabase/migrations/20270323000000_member_registry_import_exceptions.sql", import.meta.url), "utf8"));
    const sql = "select public.admin_record_member_registry_import_exceptions($1,$2::jsonb) as saved";
    const rows = [{ row_number: 3, reason: "Missing PCN", raw_record: { name: "Example" } }];
    await assert.rejects(db.query(sql, ["roster.xlsx", JSON.stringify(rows)]), error => error.code === "42702");
    await db.exec(readFileSync(new URL("../supabase/migrations/20270324000001_fix_roster_import_exception_conflict.sql", import.meta.url), "utf8"));
    assert.equal((await db.query(sql, ["roster.xlsx", JSON.stringify(rows)])).rows[0].saved, 1);
    rows[0].reason = "Still missing PCN";
    await db.query(sql, ["roster.xlsx", JSON.stringify(rows)]);
    const saved = await db.query("select source_file, row_number, reason from public.member_registry_import_exceptions");
    assert.equal(saved.rows.length, 1);
    assert.equal(saved.rows[0].reason, "Still missing PCN");
    assert.equal(saved.rows[0].source_file, "roster.xlsx");
    await db.exec("create or replace function public.is_admin() returns boolean language sql as $$ select false $$;");
    await assert.rejects(db.query(sql, ["roster.xlsx", JSON.stringify(rows)]), error => error.code === "42501");
  } finally {
    await db.close();
  }
});
