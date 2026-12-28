import { redirect } from "next/navigation";
import { DigitalIdCard } from "@/components/member/digital-id-card";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic="force-dynamic";
export default async function MemberIdPage(){
  const {supabase}=await requireMemberSession({ requireCurrentDues: true });
  const {data,error}=await supabase.rpc("member_digital_id");
  if(error||!data)redirect("/member");
  return <DigitalIdCard member={data as {token:string;member_name:string;pcn_number:string;member_class:string;zone:string;practice_type:string}}/>;
}
