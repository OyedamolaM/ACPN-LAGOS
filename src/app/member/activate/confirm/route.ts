import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { findActivationRoster } from "@/lib/member-roster-activation";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const failure = new URL("/member/activate?error=verification", url.origin);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(failure);
  const supabase = await createSupabaseServerClient();
  try {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) return NextResponse.redirect(failure);
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user?.email_confirmed_at || !user.email) throw new Error("Activation verification failed.");
    if (user.app_metadata.member_signup_pending === true) {
      const { data: required, error } = await supabase.rpc("my_password_change_required");
      if (error) throw error;
      return NextResponse.redirect(new URL(required ? "/member/change-password?next=%2Fmember%2Fprofile" : "/member/profile", url.origin));
    }
    if (user.app_metadata.roster_activation_pending !== true) throw new Error("Activation verification failed.");
    const pcn = user.app_metadata.imported_roster_pcn;
    if (typeof pcn !== "string" || pcn !== user.user_metadata.pcn_number) throw new Error("Activation identity mismatch.");
    const row = await findActivationRoster(createSupabaseServiceClient(), pcn);
    if (!row || row.email.toLowerCase() !== user.email.toLowerCase() || (row.claimed_user_id && row.claimed_user_id !== user.id)) throw new Error("Roster ownership mismatch.");
    const { data: required, error: requirementError } = await supabase.rpc("my_password_change_required");
    if (requirementError || required !== true) throw new Error("Account setup requirement unavailable.");
    // Verification proves mailbox ownership; the mandatory password screen still
    // gates portal access before an imported account can be used normally.
    return NextResponse.redirect(new URL("/member/change-password?next=%2Fmember%2Fprofile", url.origin));
  } catch {
    await supabase.auth.signOut();
    return NextResponse.redirect(failure);
  }
}
