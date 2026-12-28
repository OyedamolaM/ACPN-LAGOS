import Link from "next/link";
import { requireMemberSession } from "@/lib/member-auth";
import { MemberProgrammes } from "@/components/member/member-programmes";

export const dynamic="force-dynamic";

export default async function MemberProgrammesPage(){
  const {supabase,user}=await requireMemberSession({ requireCurrentDues: true });
  const {data:profile}=await supabase.from("member_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
  if(!profile)return <main className="min-h-screen bg-[#f7f8f4] p-8"><Link href="/member/login" className="font-semibold text-[#126b4a]">Sign in with a member account to continue.</Link></main>;
  return <MemberProgrammes userId={user.id}/>;
}
