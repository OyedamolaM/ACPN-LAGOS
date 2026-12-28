import { notFound } from "next/navigation";
import { ZoneMemberPage } from "@/components/member/zone-member-page";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic="force-dynamic";

export default async function ZoneDetailPage({params}:{params:Promise<{zone:string}>}){
  const [{zone},session]=await Promise.all([params,requireMemberSession({ requireCurrentDues: true })]);
  const decoded=zone.trim();
  if(!decoded)notFound();
  const {data:assignments}=await session.supabase.from("member_zone_leaders").select("zone").eq("user_id",session.user.id).eq("active",true);
  const isLeader=(assignments??[]).some(row=>row.zone.toLowerCase()===decoded.toLowerCase());
  return <ZoneMemberPage zone={decoded} isLeader={isLeader}/>;
}
