import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMemberSession } from "@/lib/member-auth";
import { PortalViewSwitcher } from "@/components/portal-view-switcher";

export const dynamic = "force-dynamic";

export default async function ExecutiveHomePage() {
  const { user, supabase } = await requireMemberSession();
  const [{ data: isAdmin }, { data: roles }] = await Promise.all([
    supabase.rpc("is_admin"),
    supabase.from("member_official_roles").select("role").eq("user_id", user.id).eq("active", true),
  ]);
  const isExecutive = roles?.some((item) => item.role === "executive") ?? false;
  if (!isAdmin && !isExecutive) redirect("/member");

  return (
    <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-4xl">
        <PortalViewSwitcher current="executive" isExecutive={isExecutive} isAdmin={Boolean(isAdmin)} />
        <p className="mt-7 text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos</p>
        <h1 className="mt-2 text-3xl font-extrabold">Executive view</h1>
        <p className="mt-2 text-sm leading-6 text-[#68756e]">Use your assigned executive tools while staying signed in to the same member account.</p>
        <section className="mt-6 rounded-3xl border border-[#e4e9e1] bg-white p-6">
          <h2 className="text-lg font-extrabold">Membership statistics</h2>
          <p className="mt-2 text-sm leading-6 text-[#68756e]">View paid, owing and suspended totals, with breakdowns by zone, LGA and LCDA.</p>
          <Link href="/executive/statistics" className="mt-4 inline-flex rounded-lg bg-[#126b4a] px-5 py-3 text-sm font-bold text-white">View statistics</Link>
        </section>
        <section className="mt-4 rounded-3xl border border-[#e4e9e1] bg-white p-6">
          <h2 className="text-lg font-extrabold">State dues and zonal leader applications</h2>
          <p className="mt-2 text-sm leading-6 text-[#68756e]">Review zonal leader applications and view state dues collections.</p>
          <Link href="/executive/dues" className="mt-4 inline-flex rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white">Open executive oversight</Link>
        </section>
        <section className="mt-4 rounded-3xl border border-[#e4e9e1] bg-white p-6">
          <h2 className="text-lg font-extrabold">Meetings and attendance</h2>
          <p className="mt-2 text-sm leading-6 text-[#68756e]">Set the meeting pattern, create upcoming meeting dates and publish meeting QR codes for member check-in.</p>
          <Link href="/admin/meetings" className="mt-4 inline-flex rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white">Manage meeting schedule</Link>
        </section>
        <section className="mt-4 rounded-3xl border border-[#e4e9e1] bg-white p-6">
          <h2 className="text-lg font-extrabold">Public announcements</h2>
          <p className="mt-2 text-sm leading-6 text-[#68756e]">Publish official announcements and public notices to the ACPN Lagos website.</p>
          <Link href="/admin/announcements" className="mt-4 inline-flex rounded-full border border-[#dfe6df] px-5 py-3 text-sm font-bold text-[#126b4a]">Manage notices</Link>
        </section>
        <section className="mt-4 rounded-3xl border border-[#e4e9e1] bg-white p-6">
          <h2 className="text-lg font-extrabold">Zone pages</h2>
          <p className="mt-2 text-sm leading-6 text-[#68756e]">Review zonal leaders and see active member profiles for each zone.</p>
          <Link href="/zone" className="mt-4 inline-flex rounded-full border border-[#dfe6df] px-5 py-3 text-sm font-bold text-[#126b4a]">View zones</Link>
        </section>
      </div>
    </main>
  );
}
