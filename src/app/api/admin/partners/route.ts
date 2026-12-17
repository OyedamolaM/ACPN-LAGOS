import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
export async function GET(){
  const session=await getAdminSession("partner");if(!session)return NextResponse.json({error:"Partner reporting access required."},{status:403});
  const [partner,event]=await Promise.all([
    session.supabase.from("partner_feedback_responses").select("id,submitted_at,organization_type,overall_rating,logistics_rating,value_received,improvement_suggestion,future_interest").order("submitted_at",{ascending:false}).limit(300),
    session.supabase.from("exhibitor_event_responses").select("id,submitted_at,stage,organization,contact_name,email,phone,overall_rating,comment,suggestion").order("submitted_at",{ascending:false}).limit(300),
  ]);
  if(partner.error||event.error)return NextResponse.json({error:"Could not load partner feedback. Check that all database migrations have been applied."},{status:500});
  return NextResponse.json({responses:partner.data??[],eventResponses:event.data??[]});
}
