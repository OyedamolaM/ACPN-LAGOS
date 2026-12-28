import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function sendMemberPasswordRecovery(service: SupabaseClient, supabase: SupabaseClient, email: string, origin: string) {
  const { data: profiles, error } = await service.from("member_profiles").select("user_id").eq("account_email", email.toLowerCase()).limit(2);
  if (error) throw error;
  if (profiles?.length !== 1) return "missing" as const;
  const { data: { user }, error: userError } = await service.auth.admin.getUserById(profiles[0].user_id);
  if (userError) throw userError;
  if (!user?.email) return "missing" as const;
  const setupPending = user.app_metadata.member_signup_pending === true || user.app_metadata.roster_activation_pending === true;
  if (setupPending || !user.email_confirmed_at) {
    const { error } = await supabase.auth.signInWithOtp({ email: user.email, options: { shouldCreateUser: false, emailRedirectTo: `${origin}/member/${setupPending ? "activate" : "reset-password"}/confirm` } });
    if (error) throw error;
  } else {
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo: `${origin}/member/reset-password/confirm` });
    if (error) throw error;
  }
  return "sent" as const;
}
