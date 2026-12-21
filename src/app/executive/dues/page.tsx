import { redirect } from "next/navigation";
import { requireMemberSession } from "@/lib/member-auth";
import { ExecutiveDues } from "@/components/member/executive-dues";
export const dynamic="force-dynamic";
export default async function ExecutiveDuesPage(){const{user,supabase}=await requireMemberSession();const[{data:isAdmin},{data:roles}]=await Promise.all([supabase.rpc("is_admin"),supabase.from("member_official_roles").select("role").eq("user_id",user.id).eq("active",true)]);const isExecutive=roles?.some((item)=>item.role==="executive")??false;if(!isAdmin&&!isExecutive)redirect("/member");return <ExecutiveDues isAdmin={Boolean(isAdmin)} isExecutive={isExecutive}/>;}
