import { isAuthenticatorRequired } from "@/lib/auth-settings";
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function unavailable(phase: string, cause?: unknown) {
  const code = cause && typeof cause === "object" && "code" in cause ? cause.code : "unavailable";
  console.error("Admin verification unavailable", { phase, code });
  return { status: "unavailable" as const };
}

// Share verification between the layout and page only within this render.
// React's request cache does not reuse a user's authorization across requests.
export const getAdminAccess = cache(async (scope: "member" | "partner" = "member") => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return unavailable("configuration");
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) {
      if (userError.name === "AuthSessionMissingError" || userError.status === 401 || userError.status === 403 || ["session_not_found", "refresh_token_not_found", "refresh_token_already_used", "user_not_found", "bad_jwt"].includes(userError.code ?? "")) {
        return { status: "signed_out" as const };
      }
      return unavailable("identity", userError);
    }
    if (!user) return { status: "signed_out" as const };
    const { data: passwordChangeRequired, error: passwordChangeError } = await supabase.rpc("my_password_change_required");
    if (passwordChangeError || typeof passwordChangeRequired !== "boolean") return unavailable("password-requirement", passwordChangeError);
    if (passwordChangeRequired === true) return { status: "password_required" as const };
    const { data: allowed, error: roleError } = await supabase.rpc(scope === "partner" ? "is_partner_admin" : "is_admin");
    if (roleError || typeof allowed !== "boolean") return unavailable("reporting-role", roleError);
    if (allowed !== true) return { status: "role_required" as const };
    if (isAuthenticatorRequired()) {
      const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors();
      if (factorError || !factors) return unavailable("authenticator-factors", factorError);
      if (!factors.totp.some(factor => factor.status === "verified")) return { status: "setup_required" as const };
      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError || !assurance) return unavailable("authenticator-assurance", assuranceError);
      if (assurance.currentLevel !== "aal2") return { status: "mfa_required" as const };
    }
    return { status: "ready" as const, session: { supabase, user } };
  } catch (cause) {
    return unavailable("connection", cause);
  }
});

export async function getAdminSession(scope: "member" | "partner" = "member") {
  const access = await getAdminAccess(scope);
  return access.status === "ready" ? access.session : null;
}

export async function requireAdmin(scope: "member" | "partner" = "member") {
  const access = await getAdminAccess(scope);
  const next = encodeURIComponent(scope === "partner" ? "/admin/partners" : "/admin");
  switch (access.status) {
    case "ready": return access.session;
    case "signed_out": redirect("/admin/login?error=session");
    case "role_required": redirect("/admin/login?error=role");
    case "password_required": redirect(`/member/change-password?next=${next}`);
    case "setup_required": redirect(`/member/security?setup=1&next=${next}`);
    case "mfa_required": redirect(`/member/mfa?next=${next}`);
    case "unavailable": throw new Error("Admin verification is temporarily unavailable. Retry without signing out.");
  }
}

export async function requireSuperAdmin() {
  const session = await requireAdmin();
  const { data: allowed, error } = await session.supabase.rpc("is_super_admin");
  if (error) {
    unavailable("super-admin-role", error);
    throw new Error("Admin verification is temporarily unavailable. Retry without signing out.");
  }
  if (allowed !== true) redirect("/admin");
  return session;
}
