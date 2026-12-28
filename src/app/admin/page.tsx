import { requireAdmin } from "@/lib/auth";
import { PendingApprovals } from "@/components/admin/pending-approvals";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const { supabase } = await requireAdmin();
  const count = (table: string) => supabase.from(table).select("*", { count: "exact", head: true });
  const results = await Promise.all([count("member_profiles"), count("member_pharmacies"), count("member_dues_payments").eq("status", "paid")]);
  return <main className="mx-auto max-w-6xl p-5">
    <h1 className="text-3xl font-extrabold">Overview</h1>
    <div className="my-6 grid gap-4 sm:grid-cols-3">{["Members", "Branches", "Paid dues records"].map((label, i) => <div key={label} className="rounded-2xl border bg-white p-5"><p className="text-sm">{label}</p><p className="mt-2 text-3xl font-extrabold">{results[i].error ? "—" : results[i].count ?? 0}</p></div>)}</div>
    <PendingApprovals />
  </main>;
}
