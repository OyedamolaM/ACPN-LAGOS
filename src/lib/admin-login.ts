import type { SupabaseClient } from "@supabase/supabase-js";

// Access-check failures must never revoke an otherwise valid member session.
export async function getAdminLoginDestination(supabase: SupabaseClient, authenticatorRequired: boolean) {
  const [member, partner] = await Promise.all([supabase.rpc("is_admin"), supabase.rpc("is_partner_admin")]);
  if (member.data !== true && partner.data !== true) {
    if (member.error || partner.error) throw new Error("We couldn't verify your reporting role. Your sign-in is saved; retry when the connection is available.");
    throw new Error("This account has not been assigned a reporting role. Your member sign-in remains active.");
  }
  const destination = member.data === true ? "/admin" : "/admin/partners";
  const next = encodeURIComponent(destination);
  const { data: passwordChangeRequired, error: passwordError } = await supabase.rpc("my_password_change_required");
  if (passwordError || typeof passwordChangeRequired !== "boolean") throw new Error("We couldn't check your account security settings. Retry, or ask the administrator to check pending account-security migrations.");
  if (passwordChangeRequired === true) return `/member/change-password?next=${next}`;
  if (authenticatorRequired) {
    const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors();
    if (factorError || !factors) throw new Error("We couldn't check your authenticator. Please retry.");
    if (!factors.totp.some(factor => factor.status === "verified")) return `/member/security?setup=1&next=${next}`;
    const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError || !assurance) throw new Error("We couldn't verify your authenticator session. Please retry.");
    if (assurance.currentLevel !== "aal2") return `/member/mfa?next=${next}`;
  }
  return destination;
}
