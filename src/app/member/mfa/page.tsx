import { isAuthenticatorRequired } from "@/lib/auth-settings";
import { redirect } from "next/navigation";
import { getMemberSession } from "@/lib/member-auth";
import { MfaChallenge } from "@/components/member/mfa-challenge";

export const dynamic = "force-dynamic";

export default async function MfaPage() {
  const session = await getMemberSession({ allowMfaSetup: true, allowFirstLoginPasswordChange: true });
  if (!session) redirect("/member/login");
  const { data: passwordChangeRequired } = await session.supabase.rpc("my_password_change_required");
  if (passwordChangeRequired) redirect("/member/change-password");
  if (!isAuthenticatorRequired()) redirect("/member");
  const { data: assurance } = await session.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel === "aal2" || assurance?.nextLevel !== "aal2") redirect("/member");
  return <MfaChallenge/>;
}
