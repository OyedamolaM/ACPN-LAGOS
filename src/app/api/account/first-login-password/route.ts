import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { findActivationRoster } from "@/lib/member-roster-activation";

const schema = z.object({ password: z.string().min(8).max(256), confirm: z.string().min(8).max(256) });
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.password !== parsed.data.confirm) {
    return NextResponse.json({ error: "Enter matching passwords with at least 8 characters." }, { status: 400 });
  }
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in again to change your password." }, { status: 401 });
  if (!user.email_confirmed_at) return NextResponse.json({ error: "Verify your email before setting a password." }, { status: 403 });
  const imported = user.app_metadata.roster_activation_pending === true;
  if (imported) {
    const pcn = user.app_metadata.imported_roster_pcn;
    if (!user.email_confirmed_at || !user.email || typeof pcn !== "string" || pcn !== user.user_metadata.pcn_number) {
      return NextResponse.json({ error: "Verify your roster email before setting a password." }, { status: 403 });
    }
    const row = await findActivationRoster(createSupabaseServiceClient(), pcn);
    if (!row || row.email.toLowerCase() !== user.email.toLowerCase() || (row.claimed_user_id && row.claimed_user_id !== user.id)) {
      return NextResponse.json({ error: "Your member record needs administrator review before registration can finish." }, { status: 403 });
    }
  }
  const { data: required, error: checkError } = await supabase.rpc("my_password_change_required");
  if (checkError || required !== true) return NextResponse.json({ error: "A first-login password change is not pending." }, { status: 409 });
  const { error: updateError } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (updateError && !((imported || user.app_metadata.member_signup_pending === true) && updateError.code === "same_password")) return NextResponse.json({ error: updateError.message }, { status: 400 });
  if (imported) {
    const { error: claimError } = await supabase.rpc("claim_my_roster_account");
    if (claimError) return NextResponse.json({ error: "Your password was saved, but registration could not finish. Retry or contact ACPN Lagos." }, { status: 503 });
  }
  const { error: clearError } = await createSupabaseServiceClient().from("account_security_requirements")
    .update({ must_change_password: false, password_changed_at: new Date().toISOString() }).eq("user_id", user.id);
  if (clearError) return NextResponse.json({ error: "Password changed, but the account setup flag did not clear. Submit the new password again or contact support." }, { status: 503 });
  if (user.app_metadata.member_signup_pending === true) {
    await createSupabaseServiceClient().auth.admin.updateUserById(user.id, {
      app_metadata: { ...user.app_metadata, member_signup_pending: false },
    });
  }
  if (imported) {
    // Informational provisioning marker; access remains controlled by the
    // password requirement and the normal membership/role checks.
    await createSupabaseServiceClient().auth.admin.updateUserById(user.id, {
      app_metadata: { ...user.app_metadata, roster_activation_pending: false },
    });
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
