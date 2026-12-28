import Link from "next/link";
import { getMemberSession } from "@/lib/member-auth";
import { MfaSecuritySettings } from "@/components/member/mfa-security-settings";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function MemberSecurityPage() {
  const session = await getMemberSession({ allowMfaSetup: true, allowFirstLoginPasswordChange: true });
  if (!session) redirect("/member/login");
  const { data: passwordChangeRequired } = await session.supabase.rpc("my_password_change_required");
  if (passwordChangeRequired) redirect("/member/change-password");
  const { user } = session;
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-2xl"><Link href="/member" className="text-sm font-bold text-[#126b4a]">← Member home</Link><header className="mb-6 mt-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">Signed in as {user.email}</p><h1 className="mt-2 text-3xl font-extrabold">Security settings</h1></header><MfaSecuritySettings/></div></main>;
}
