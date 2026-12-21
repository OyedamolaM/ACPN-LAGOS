import { requireAdmin } from "@/lib/auth";
import { MemberApplications } from "@/components/admin/member-applications";
import { MemberRegistryImport } from "@/components/admin/member-registry-import";

export const dynamic = "force-dynamic";

export default async function AdminMembersPage() {
  const { supabase } = await requireAdmin();
  const { count, error } = await supabase.from("member_registry_2026").select("pcn_number", { count: "exact", head: true });
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl">
    <header><a href="/admin" className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos administration</a><h1 className="mt-2 text-3xl font-extrabold">Member verification</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#68756e]">Import the approved 2026 paid-dues roster, then review member account applications. A roster match supports review; an administrator makes the approval decision.</p></header>
    <div className="mt-7"><MemberRegistryImport onImported={() => {}} /></div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-[#fff5f1] p-4 text-sm text-[#9f422e]">Could not read roster status. Apply the member profile migration, then refresh this page.</p>}
    <p className="mt-4 text-sm text-[#68756e]">Roster records loaded: <strong>{count ?? "—"}</strong></p>
    <div className="mt-7"><MemberApplications /></div>
  </div></main>;
}

