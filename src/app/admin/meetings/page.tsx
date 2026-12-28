import Link from "next/link";
import { EventManager } from "@/components/admin/event-manager";
import { EventPaymentReview } from "@/components/admin/event-payment-review";
import { EventReceiptLookup } from "@/components/admin/event-receipt-lookup";
import { redirect } from "next/navigation";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic="force-dynamic";

export default async function AdminMeetingsPage(){
  const {user,supabase}=await requireMemberSession();
  const [{data:isAdmin},{data:officials}]=await Promise.all([
    supabase.rpc("is_admin"),
    supabase.from("member_official_roles").select("role").eq("user_id",user.id).eq("active",true),
  ]);
  const isExecutive=officials?.some(row=>row.role==="executive")??false;
  if(!isAdmin&&!isExecutive)redirect("/member");
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl"><Link href={isAdmin?"/admin":"/executive"} className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos {isAdmin?"administration":"executive view"}</Link><h1 className="mt-2 text-3xl font-extrabold">Meetings and attendance</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#68756e]">Set meeting schedules, open member registration, publish meeting details and create meeting-specific attendance QR codes. Each member’s attendance is saved to their account.</p><div className="mt-7 space-y-5">{isAdmin&&<EventReceiptLookup/>}<EventManager userId={user.id} isAdmin={Boolean(isAdmin)}/>{isAdmin&&<EventPaymentReview/>}</div></div></main>;
}
