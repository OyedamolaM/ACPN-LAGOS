import Link from "next/link";
import { MemberDirectory } from "@/components/member/member-directory";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic="force-dynamic";

export default async function MemberDirectoryPage(){
  const {supabase,user}=await requireMemberSession({ requireCurrentDues: true });
  const {data:profile}=await supabase.from("member_profiles").select("profile_status").eq("user_id",user.id).maybeSingle();
  if(profile?.profile_status!=="active")return <main className="min-h-screen bg-[#f7f8f4] px-4 py-12"><section className="mx-auto max-w-xl rounded-3xl border border-[#e4e9e1] bg-white p-7"><Link href="/member" className="text-sm font-bold text-[#126b4a]">Member home</Link><h1 className="mt-5 text-2xl font-extrabold">Directory access requires an active account</h1><p className="mt-2 text-sm leading-6 text-[#68756e]">Complete the member profile and wait for ACPN Lagos review. Only active members can search the directory.</p></section></main>;
  return <MemberDirectory/>;
}
