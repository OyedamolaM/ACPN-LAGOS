import { ImportedBranches } from "@/components/member/imported-branches";
import Link from "next/link";
import { SuperintendentPanel } from "@/components/member/superintendent-panel";
import { PharmacyManager } from "@/components/member/pharmacy-manager";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic="force-dynamic";

export default async function MemberPharmaciesPage(){
  const {supabase,user}=await requireMemberSession();
  const {data:profile}=await supabase.from("member_profiles").select("profile_status").eq("user_id",user.id).maybeSingle();
  if(!profile||!["incomplete","pending_review","needs_changes","active"].includes(profile.profile_status))return <main className="min-h-screen bg-[#f7f8f4] p-8"><section className="mx-auto max-w-xl rounded-3xl border border-[#e4e9e1] bg-white p-7"><Link href="/member" className="text-sm font-bold text-[#126b4a]">Member home</Link><h1 className="mt-4 text-2xl font-extrabold">Pharmacy registration unavailable</h1><p className="mt-2 text-sm leading-6 text-[#68756e]">Please contact ACPN Lagos for help with your account.</p></section></main>;
  return <><ImportedBranches/><PharmacyManager userId={user.id}/><div className="bg-[#f7f8f4] px-4 sm:px-8"><SuperintendentPanel/></div></>;
}
