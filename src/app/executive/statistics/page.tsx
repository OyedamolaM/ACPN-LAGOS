import { redirect } from "next/navigation";
import { requireMemberSession } from "@/lib/member-auth";
import { MemberStatistics } from "@/components/admin/member-statistics";
import { PortalViewSwitcher } from "@/components/portal-view-switcher";

export const dynamic = "force-dynamic";

export default async function ExecutiveStatisticsPage() {
  const { user, supabase } = await requireMemberSession();
  const [{ data: isAdmin }, { data: roles }] = await Promise.all([
    supabase.rpc("is_admin"),
    supabase.from("member_official_roles").select("role").eq("user_id", user.id).eq("active", true),
  ]);
  const isExecutive = roles?.some(item => item.role === "executive") ?? false;
  if (!isAdmin && !isExecutive) redirect("/member");
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl">
    <PortalViewSwitcher current="executive" isExecutive={isExecutive} isAdmin={Boolean(isAdmin)} />
    <p className="mt-7 text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos</p>
    <h1 className="mt-2 text-3xl font-extrabold">Membership and dues statistics</h1>
    <p className="mt-2 text-sm leading-6 text-[#68756e]">Current totals for paid, owing and suspended members, with zone, LGA and LCDA breakdowns.</p>
    <div className="mt-6"><MemberStatistics /></div>
  </div></main>;
}
