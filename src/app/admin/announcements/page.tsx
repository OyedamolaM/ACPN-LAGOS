import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMemberSession } from "@/lib/member-auth";
import { AnnouncementsManager } from "@/components/admin/announcements-manager";

export const dynamic="force-dynamic";
export default async function AdminAnnouncementsPage(){
  const {supabase,user}=await requireMemberSession();
  const [{data:isAdmin},{data:roles}]=await Promise.all([supabase.rpc("is_admin"),supabase.from("member_official_roles").select("role").eq("user_id",user.id).eq("active",true)]);
  const isExecutive=roles?.some(item=>item.role==="executive")??false;
  if(!isAdmin&&!isExecutive)redirect("/member");
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl"><Link href={isAdmin?"/admin":"/executive"} className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos {isAdmin?"administration":"executive view"}</Link><h1 className="mt-2 text-3xl font-extrabold">News and notices</h1><p className="mt-2 text-sm leading-6 text-[#68756e]">Prepare chapter updates and publish them on the public website.</p><div className="mt-7"><AnnouncementsManager isAdmin={Boolean(isAdmin)} userId={user.id}/></div></div></main>;
}
