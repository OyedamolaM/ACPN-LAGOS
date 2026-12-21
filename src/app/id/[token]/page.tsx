import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic="force-dynamic";
export default async function VerifyMemberIdPage({params}:{params:Promise<{token:string}>}){
  const {token}=await params;
  const {data:member}=await (await createSupabaseServerClient()).rpc("verify_member_digital_id",{target_token:token});
  const valid=Boolean(member?.valid);
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-12"><section className="mx-auto max-w-lg rounded-3xl border border-[#e4e9e1] bg-white p-7 sm:p-9"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos · ID verification</p><div className={`mt-5 rounded-2xl p-4 text-sm font-bold ${valid?"bg-[#edf5ec] text-[#126b4a]":"bg-[#fff2ed] text-[#a33e2a]"}`}>{valid?"Valid active member ID":"This ID is invalid or the membership is not active"}</div>{member&&<><h1 className="mt-6 text-2xl font-extrabold">{member.member_name}</h1><p className="mt-2 text-sm">PCN: <strong>{member.pcn_number}</strong></p><p className="mt-1 text-sm">Class: {member.member_class}</p><p className="mt-1 text-sm">Zone: {member.zone}</p><p className="mt-1 text-sm capitalize">Practice: {member.practice_type}</p></>}<Link href="/" className="mt-7 inline-block text-sm font-bold text-[#126b4a]">ACPN Lagos</Link></section></main>;
}
