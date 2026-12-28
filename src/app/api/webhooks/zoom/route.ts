import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

type ZoomWebhook={event?:string;payload?:{plainToken?:string;object?:{session_name?:string;recording_files?:Array<{file_type?:string;download_url?:string}>}};download_token?:string};

export async function POST(request:Request){
  const raw=await request.text();let body:ZoomWebhook;
  try{body=JSON.parse(raw) as ZoomWebhook;}catch{return NextResponse.json({error:"Invalid JSON"},{status:400});}
  const secret=process.env.ZOOM_VIDEO_SDK_WEBHOOK_SECRET;
  if(!secret)return NextResponse.json({error:"Zoom webhook secret is not configured"},{status:503});
  if(body.event==="endpoint.url_validation"){
    const plainToken=body.payload?.plainToken;if(!plainToken)return NextResponse.json({error:"Missing Zoom validation token"},{status:400});
    return NextResponse.json({plainToken,encryptedToken:createHmac("sha256",secret).update(plainToken).digest("hex")});
  }
  const timestamp=request.headers.get("x-zm-request-timestamp")??"";const signature=request.headers.get("x-zm-signature")??"";
  const age=Math.abs(Date.now()/1000-Number(timestamp));if(!timestamp||!signature||!Number.isFinite(age)||age>300)return NextResponse.json({error:"Invalid or expired Zoom signature"},{status:401});
  const expected=`v0=${createHmac("sha256",secret).update(`v0:${timestamp}:${raw}`).digest("hex")}`;
  const expectedBytes=Buffer.from(expected);const signatureBytes=Buffer.from(signature);
  if(expectedBytes.length!==signatureBytes.length||!timingSafeEqual(expectedBytes,signatureBytes))return NextResponse.json({error:"Invalid Zoom signature"},{status:401});
  if(body.event!=="session.recording_summary_completed")return NextResponse.json({received:true});
  const sessionName=body.payload?.object?.session_name??"";const match=/^acpn-([0-9a-f-]{36})$/i.exec(sessionName);
  const summaryFile=body.payload?.object?.recording_files?.find(file=>file.file_type==="SUMMARY"&&file.download_url);
  if(!match||!summaryFile?.download_url||!body.download_token)return NextResponse.json({error:"Zoom summary payload is incomplete"},{status:400});
  try{
    const response=await fetch(summaryFile.download_url,{headers:{Authorization:`Bearer ${body.download_token}`},redirect:"follow",cache:"no-store"});
    if(!response.ok)return NextResponse.json({error:"Zoom summary download failed"},{status:502});
    const summary=await response.json();const supabase=createSupabaseServiceClient();
    const {error}=await supabase.from("member_events").update({zoom_summary:summary,zoom_summary_ready_at:new Date().toISOString()}).eq("id",match[1]);
    if(error)throw error;
    return NextResponse.json({received:true});
  }catch{return NextResponse.json({error:"Zoom summary could not be saved"},{status:502});}
}
