import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request:Request){
  const b=await request.json().catch(()=>null);
  if(!b||!(b.organization_type==="exhibitor"||b.organization_type==="sponsor")||!Number.isInteger(b.overall_rating)||b.overall_rating<1||b.overall_rating>5||!Number.isInteger(b.logistics_rating)||b.logistics_rating<1||b.logistics_rating>5||typeof b.value_received!=="string"||b.value_received.length>3000||typeof b.improvement_suggestion!=="string"||b.improvement_suggestion.length>3000||!["yes","maybe","no"].includes(b.future_interest))return NextResponse.json({error:"Review your answers and try again."},{status:400});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(!url||!key)return NextResponse.json({error:"Partner feedback is not available yet."},{status:503});
  const db=createClient(url,key,{auth:{persistSession:false}});const {error}=await db.from("partner_feedback_responses").insert({organization_type:b.organization_type,event_year:2027,overall_rating:b.overall_rating,logistics_rating:b.logistics_rating,value_received:b.value_received,improvement_suggestion:b.improvement_suggestion,future_interest:b.future_interest});
  if(error)return NextResponse.json({error:"We couldn't save your feedback. Please try again."},{status:500});return NextResponse.json({ok:true},{status:201});
}
