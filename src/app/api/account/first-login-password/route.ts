import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

const schema = z.object({ password: z.string().min(8).max(256), confirm: z.string().min(8).max(256) });
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.password !== parsed.data.confirm) {
    return NextResponse.json({ error: "Enter matching passwords with at least 8 characters." }, { status: 400 });
  }
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in again to change your password." }, { status: 401 });
  const { data: required, error: checkError } = await supabase.rpc("my_password_change_required");
  if (checkError || required !== true) return NextResponse.json({ error: "A first-login password change is not pending." }, { status: 409 });
  const { error: updateError } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 400 });
  const { error: clearError } = await createSupabaseServiceClient().from("account_security_requirements")
    .update({ must_change_password: false, password_changed_at: new Date().toISOString() }).eq("user_id", user.id);
  if (clearError) return NextResponse.json({ error: "Password changed, but the account setup flag did not clear. Submit the new password again or contact support." }, { status: 503 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
