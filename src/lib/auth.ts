import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getAdminSession(scope: "member" | "partner" = "member") {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: passwordChangeRequired, error: passwordChangeError } = await supabase.rpc("my_password_change_required");
  if (passwordChangeError || passwordChangeRequired === true) return null;
  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (!factors?.totp.some((factor) => factor.status === "verified")) return null;
  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") return null;
  const { data: allowed, error } = await supabase.rpc(scope === "partner" ? "is_partner_admin" : "is_admin");
  if (error || !allowed) return null;
  return { supabase, user };
}

export async function requireAdmin() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login?error=unauthorized");
  return session;
}

export async function requireSuperAdmin() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login?error=unauthorized");
  const { data: allowed, error } = await session.supabase.rpc("is_super_admin");
  if (error || !allowed) redirect("/admin");
  return session;
}
