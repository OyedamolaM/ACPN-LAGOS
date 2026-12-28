import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { provisionRosterAccounts } from "@/lib/member-roster-activation";

const rosterRow = z.object({
  pcn_number: z.string().trim().min(1).max(40),
  full_name: z.string().trim().min(1).max(250),
  email: z.string().trim().max(254).default(""),
  phone: z.string().trim().max(30).default(""),
  zone: z.string().trim().max(120).default(""),
  premise_name: z.string().trim().max(200).default(""),
});

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Administrator sign-in required." }, { status: 401 });
  try {
    const body: unknown = await request.json();
    const parsed = z.object({ rows: z.array(rosterRow).min(1).max(500) }).safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Roster batch is invalid. Review its PCN and member name columns." }, { status: 400 });
    const { data, error } = await session.supabase.rpc("import_member_registry_2026", { import_rows: parsed.data.rows });
    if (error) {
      console.error("Member registry import failed", { code: error.code });
      return NextResponse.json({ error: ["42P01", "42883", "PGRST202", "PGRST204"].includes(error.code) ? "Apply the member profile migration before importing the roster." : "The roster batch could not be saved." }, { status: 503 });
    }
    let accounts;
    try {
      accounts = await provisionRosterAccounts(createSupabaseServiceClient(), parsed.data.rows);
    } catch {
      accounts = { created: 0, existing: 0, needsEmail: 0, failed: parsed.data.rows.length };
    }
    return NextResponse.json({ imported: Number(data) || 0, accounts });
  } catch {
    return NextResponse.json({ error: "The roster batch could not be read." }, { status: 400 });
  }
}


