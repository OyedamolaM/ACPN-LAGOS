import { isAuthenticatorRequired } from "@/lib/auth-settings";
import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMemberProfileComplete } from "@/lib/member-profile-completion";

export async function getMemberSession(options: { allowMfaSetup?: boolean; allowFirstLoginPasswordChange?: boolean } = {}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  if (!options.allowFirstLoginPasswordChange) {
    const { data: passwordChangeRequired, error } = await supabase.rpc("my_password_change_required");
    if (error || passwordChangeRequired === true) return null;
  }
  if (isAuthenticatorRequired() && !options.allowMfaSetup) {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    if (!factors?.totp.some((factor) => factor.status === "verified")) return null;
    const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") return null;
  }
  return { supabase, user };
}

export async function requireMemberSession(options: { allowProfileCompletion?: boolean; requireCurrentDues?: boolean } = {}) {
  const session = await getMemberSession({ allowMfaSetup: true, allowFirstLoginPasswordChange: true });
  if (!session) redirect("/member/login");
  const { data: passwordChangeRequired } = await session.supabase.rpc("my_password_change_required");
  if (passwordChangeRequired === true) redirect("/member/change-password");
  if (isAuthenticatorRequired()) {
    const { data: factors } = await session.supabase.auth.mfa.listFactors();
    if (!factors?.totp.some((factor) => factor.status === "verified")) redirect("/member/security?setup=1");
    const { data: assurance } = await session.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") redirect("/member/mfa");
  }
  if (!options.allowProfileCompletion) {
    const { data: profile } = await session.supabase.from("member_profiles")
      .select("profile_status,first_name,surname,member_class,gender,date_of_birth,graduation_year,graduation_school,pcn_number,whatsapp_phone,premise_name,premise_address,office_phone,company_email,zone,lga,lcda,practice_type,practice_role,has_emblem,zone_position,zone_position_other")
      .eq("user_id", session.user.id).maybeSingle();
    if (profile?.profile_status === "active" && !isMemberProfileComplete(profile)) {
      redirect("/member/profile?required=1");
    }
  }
  if (options.requireCurrentDues) {
    const { data: canAccess, error } = await session.supabase.rpc("member_has_current_dues_access");
    if (error || canAccess !== true) redirect("/member/dues?access=overdue");
  }
  return session;
}
