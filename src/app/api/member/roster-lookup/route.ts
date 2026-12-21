import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

const inputSchema = z.object({ pcn: z.string().trim().min(1).max(40) });

export async function POST(request: Request) {
  try {
    const parsed = inputSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter your PCN registration number." }, { status: 400 });
    const pcn = parsed.data.pcn.replace(/\s/g, "").toUpperCase();
    const supabase = createSupabaseServiceClient();
    const { data, error } = await supabase.from("member_registry_2026")
      .select("pcn_number,full_name,email,phone,zone,premise_name,dues_2026_paid,claimed_user_id")
      .ilike("pcn_number", pcn).maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "We could not find that PCN on the ACPN Lagos 2026 paid-dues list. Check the number or contact ACPN Lagos." }, { status: 404 });
    if (data.claimed_user_id) return NextResponse.json({ error: "This member record has already been claimed. Use sign in or contact ACPN Lagos for help." }, { status: 409 });
    return NextResponse.json({ member: {
      pcn_number: data.pcn_number, full_name: data.full_name,
      email: data.email, phone: data.phone, zone: data.zone,
      premise_name: data.premise_name, dues_2026_paid: data.dues_2026_paid,
    } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Member lookup is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
