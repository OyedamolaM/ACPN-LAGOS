import { redirect } from "next/navigation";
import { MemberProfileForm, type MemberProfile } from "@/components/member/member-profile-form";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic = "force-dynamic";

export default async function MemberProfilePage() {
  const { supabase, user } = await requireMemberSession({ allowProfileCompletion: true });
  const { data: profile, error } = await supabase.from("member_profiles").select("*").eq("user_id", user.id).maybeSingle();
  if (error || !profile) redirect("/member");
  if (profile.profile_status === "incomplete") {
    if (!profile.pcn_number && typeof user.user_metadata.application_pcn === "string") profile.pcn_number = user.user_metadata.application_pcn.slice(0,40);
    if (!profile.whatsapp_phone && typeof user.user_metadata.application_phone === "string") profile.whatsapp_phone = user.user_metadata.application_phone.slice(0,30);
  }
  return <MemberProfileForm userId={user.id} email={user.email ?? ""} initialProfile={profile as MemberProfile}/>;
}
