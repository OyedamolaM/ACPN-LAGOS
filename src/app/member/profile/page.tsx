import { redirect } from "next/navigation";
import { MemberProfileForm, type MemberProfile } from "@/components/member/member-profile-form";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic = "force-dynamic";

export default async function MemberProfilePage() {
  const { supabase, user } = await requireMemberSession({ allowProfileCompletion: true });
  const { data: profile, error } = await supabase.from("member_profiles").select("*").eq("user_id", user.id).maybeSingle();
  if (error || !profile) redirect("/member");
  return <MemberProfileForm userId={user.id} email={user.email ?? ""} initialProfile={profile as MemberProfile}/>;
}
