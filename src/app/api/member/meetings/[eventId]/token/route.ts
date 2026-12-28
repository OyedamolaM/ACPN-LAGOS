import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";

function b64url(value:string){return Buffer.from(value).toString("base64url");}
function createZoomToken(sessionName:string,userId:string,host:boolean){
  const key=process.env.ZOOM_VIDEO_SDK_KEY;
  const secret=process.env.ZOOM_VIDEO_SDK_SECRET;
  if(!key||!secret)throw new Error("Zoom Video SDK credentials are not configured.");
  const issuedAt=Math.floor(Date.now()/1000)-30;
  const header=b64url(JSON.stringify({alg:"HS256",typ:"JWT"}));
  const payload=b64url(JSON.stringify({app_key:key,role_type:host?1:0,tpc:sessionName,version:1,iat:issuedAt,exp:issuedAt+28800,session_key:userId,user_identity:userId,cloud_recording_option:0,cloud_recording_transcript_option:process.env.ZOOM_VIDEO_SDK_SUMMARIES_ENABLED==="true"?2:0}));
  const unsigned=`${header}.${payload}`;
  return `${unsigned}.${createHmac("sha256",secret).update(unsigned).digest("base64url")}`;
}

export async function POST(_request:Request,{params}:{params:Promise<{eventId:string}>}){
  const session=await getMemberSession();
  if(!session)return NextResponse.json({error:"Sign in to join this meeting."},{status:401});
  const {eventId}=await params;
  const {supabase,user}=session;
  const [{data:event,error:eventError},{data:profile},{data:canManage}]=await Promise.all([
    supabase.from("member_events").select("id,title,event_type,mode,starts_at,ends_at,registration_required,fee_amount_kobo,created_by,status").eq("id",eventId).maybeSingle(),
    supabase.from("member_profiles").select("first_name,middle_names,surname,profile_status").eq("user_id",user.id).maybeSingle(),
    supabase.rpc("can_manage_member_meetings"),
  ]);
  const {data:duesAccess}=await supabase.rpc("member_has_current_dues_access");
  if(!duesAccess)return NextResponse.json({error:"Annual dues are overdue. Review dues to restore member-service access."},{status:403});
  if(eventError||!event||event.status!=="published"||event.event_type!=="meeting"||event.mode==="physical")return NextResponse.json({error:"This virtual meeting is unavailable."},{status:404});
  if(profile?.profile_status!=="active")return NextResponse.json({error:"An active member profile is required."},{status:403});
  const {data:eligible}=await supabase.rpc("can_access_member_event",{target_event:eventId});
  if(!eligible)return NextResponse.json({error:"Your account is not eligible for this meeting."},{status:403});
  if(event.registration_required){
    const {data:registration}=await supabase.from("member_event_registrations").select("id").eq("event_id",eventId).eq("user_id",user.id).eq("status","registered").maybeSingle();
    if(!registration)return NextResponse.json({error:"Register for this meeting before joining."},{status:403});
  }
  if(event.fee_amount_kobo>0){
    const {data:payment}=await supabase.from("member_event_payments").select("id").eq("event_id",eventId).eq("user_id",user.id).eq("status","paid").maybeSingle();
    if(!payment)return NextResponse.json({error:"Complete the meeting payment before joining."},{status:403});
  }
  const now=Date.now();
  if(now<Date.parse(event.starts_at)-30*60*1000||now>Date.parse(event.ends_at))return NextResponse.json({error:"The meeting room opens 30 minutes before the scheduled start and closes at its end time."},{status:403});
  try{
    const sessionName=`acpn-${event.id}`;
    const memberName=[profile.first_name,profile.middle_names,profile.surname].filter(Boolean).join(" ").trim()||"ACPN member";
    const isHost=event.created_by===user.id||Boolean(canManage);
    return NextResponse.json({sessionName,token:createZoomToken(sessionName,user.id,isHost),userName:memberName,isHost});
  }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Could not authorize Zoom meeting access."},{status:503});}
}
