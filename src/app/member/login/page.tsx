import { isAuthenticatorRequired } from "@/lib/auth-settings";
import type { Metadata } from "next";
import { MemberAuthForm } from "@/components/member/member-auth-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Member sign in | ACPN Lagos" };
export default async function MemberLoginPage({searchParams}:{searchParams:Promise<{next?:string}>}) {
  const {next}=await searchParams;
  const returnTo=next?.startsWith("/member/")&&!next.startsWith("//")?next:"/member";
  return <MemberAuthForm mode="login" returnTo={returnTo} authenticatorRequired={isAuthenticatorRequired()}/>;
}
