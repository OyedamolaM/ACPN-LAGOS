import Link from "next/link";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic="force-dynamic";

export default async function ZoneIndexPage(){
  const {supabase}=await requireMemberSession({ requireCurrentDues: true });
  const {data,error}=await supabase.rpc("member_accessible_zones");
  const zones=(error?[]:(data??[])) as string[];
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-3xl"><Link href="/member" className="text-sm font-bold text-[#126b4a]">Member home</Link><p className="mt-6 text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos Â· Zones</p><h1 className="mt-2 text-3xl font-extrabold">Zone pages</h1><p className="mt-2 text-sm leading-6 text-[#68756e]">Open your zone to see its current leaders and active member profiles.</p>{zones.length?<div className="mt-6 grid gap-3 sm:grid-cols-2">{zones.map(zone=><Link key={zone} href={`/zone/${encodeURIComponent(zone)}`} className="rounded-2xl border border-[#e4e9e1] bg-white p-5 font-bold hover:border-[#126b4a]">{zone} Zone<span className="mt-1 block text-xs font-normal text-[#68756e]">View leaders and active members</span></Link>)}</div>:<section className="mt-6 rounded-3xl border border-[#e4e9e1] bg-white p-6"><h2 className="font-bold">No zone is available for this account yet</h2><p className="mt-2 text-sm leading-6 text-[#68756e]">Complete your member profile with your zone, or contact ACPN Lagos if the zone needs correction.</p></section>}</div></main>;
}
