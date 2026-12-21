import Link from "next/link";
import { MemberEvents } from "@/components/member/member-events";
import { getMemberSession } from "@/lib/member-auth";
import { redirect } from "next/navigation";

export const dynamic="force-dynamic";

export default async function MemberEventsPage({searchParams}:{searchParams:Promise<{checkin?:string}>}){
  const params=await searchParams;
  const session=await getMemberSession();
  if(!session){const next=params.checkin?`/member/events?checkin=${encodeURIComponent(params.checkin)}`:"/member/events";redirect(`/member/login?next=${encodeURIComponent(next)}`);}
  const {supabase,user}=session;
  const {data:canAccessDuesServices}=await supabase.rpc("member_has_current_dues_access");
  if(!canAccessDuesServices)return <main className="min-h-screen bg-[#f7f8f4] p-8"><section className="mx-auto max-w-xl rounded-3xl border border-[#f0d1c7] bg-white p-7"><Link href="/member/dues?access=overdue" className="text-sm font-bold text-[#126b4a]">Review dues</Link><h1 className="mt-4 text-2xl font-extrabold">Member services paused</h1><p className="mt-2 text-sm leading-6 text-[#68756e]">Annual dues are overdue. Meeting registration and attendance remain unavailable until payment is confirmed. Dues payment and support stay available.</p></section></main>;
  const {data:profile}=await supabase.from("member_profiles").select("profile_status").eq("user_id",user.id).maybeSingle();
  if(profile?.profile_status!=="active")return <main className="min-h-screen bg-[#f7f8f4] p-8"><section className="mx-auto max-w-xl rounded-3xl border border-[#e4e9e1] bg-white p-7"><Link href="/member" className="text-sm font-bold text-[#126b4a]">Member home</Link><h1 className="mt-4 text-2xl font-extrabold">Active member account required</h1><p className="mt-2 text-sm leading-6 text-[#68756e]">Only active member accounts can register for events or record attendance.</p></section></main>;
  return <MemberEvents userId={user.id} checkInEventId={params.checkin??""}/>;
}
