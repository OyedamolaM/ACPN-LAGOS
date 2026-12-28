import { redirect } from "next/navigation";
import { ZoomMeetingRoom } from "@/components/member/zoom-meeting-room";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic="force-dynamic";
export default async function ZoomMeetingPage({params}:{params:Promise<{eventId:string}>}){
  const {eventId}=await params;const {supabase}=await requireMemberSession({ requireCurrentDues: true });
  const {data:event}=await supabase.from("member_events").select("title,event_type,mode,status").eq("id",eventId).maybeSingle();
  if(!event||event.status!=="published"||event.event_type!=="meeting"||event.mode==="physical")redirect("/member/events");
  return <ZoomMeetingRoom eventId={eventId} title={event.title}/>;
}
