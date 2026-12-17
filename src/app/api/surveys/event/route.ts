import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isEventSurveyOpen } from "@/lib/survey-availability";
import { validateMemberDetails } from "@/lib/survey";

export async function POST(request:Request){
  const body=await request.json().catch(()=>null);
  if(!body||!(body.stage==="during"||body.stage==="post"))return NextResponse.json({error:"Choose a valid survey."},{status:400});
  if(!isEventSurveyOpen(body.stage))return NextResponse.json({error:"This survey is not available right now."},{status:403});
  if(!validateMemberDetails(body))return NextResponse.json({error:"Please provide a valid name, email, phone number, pharmacy premises and zone."},{status:400});
  const member = { full_name:body.full_name.trim(),email:body.email.trim(),phone:body.phone.trim(),premise:body.premise.trim(),zone:body.zone.trim() };
  const rating=Number(body.overall_rating);
  if(!Number.isInteger(rating)||rating<1||rating>5)return NextResponse.json({error:"Choose a rating from 1 to 5."},{status:400});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return NextResponse.json({error:"Survey submissions are not available yet. Please check back soon."},{status:503});
  const db=createClient(url,key,{auth:{persistSession:false}});
  let result;
  if(body.stage==="during"){
    const permitted=["very_useful","useful","somewhat_useful","not_useful"];
    if(typeof body.session_usefulness!=="string"||!permitted.includes(body.session_usefulness)||typeof body.comment!=="string"||body.comment.length>3000||typeof body.support_needed!=="string"||body.support_needed.length>2000)return NextResponse.json({error:"Review your answers and try again."},{status:400});
    result=await db.from("during_conference_responses").insert({...member,overall_rating:rating,session_usefulness:body.session_usefulness,comment:body.comment,support_needed:body.support_needed});
  }else{
    if(typeof body.would_recommend!=="boolean"||typeof body.most_valuable!=="string"||body.most_valuable.length>3000||typeof body.improvement_suggestion!=="string"||body.improvement_suggestion.length>3000||typeof body.future_topics!=="string"||body.future_topics.length>2000)return NextResponse.json({error:"Review your answers and try again."},{status:400});
    result=await db.from("post_conference_responses").insert({...member,overall_rating:rating,would_recommend:body.would_recommend,most_valuable:body.most_valuable,improvement_suggestion:body.improvement_suggestion,future_topics:body.future_topics});
  }
  if(result.error)return NextResponse.json({error:"We couldn't save your response. Please try again."},{status:500});
  return NextResponse.json({ok:true},{status:201});
}
