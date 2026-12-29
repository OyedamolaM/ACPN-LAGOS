import { requireAdmin } from "@/lib/auth";
import { PendingApprovals } from "@/components/admin/pending-approvals";
import { loadImportedPharmacies, readReportRows, rosterEmailReadiness } from "@/lib/imported-roster-report";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const { supabase } = await requireAdmin();
  const count = (table: string) => supabase.from(table).select("*", { count: "exact", head: true });
  const results = await Promise.allSettled([
    count("member_registry_2026"),
    count("member_profiles"),
    loadImportedPharmacies(supabase).then(rows => ({count: rows.length, error: null})),
    count("member_pharmacies"),
    count("member_payment_ledger"),
    count("member_dues_payments").eq("status", "paid"),
    readReportRows<{email:string}>(supabase,"member_registry_2026","pcn_number,email","pcn_number").then(rosterEmailReadiness),
  ]);
  const labels = ["Imported members", "Member portal profiles", "Imported pharmacy records", "Registered branches", "Recorded paid levies", "Confirmed online / uploaded dues payments"];
  const emailResult=results[6];
  return <main className="mx-auto max-w-6xl p-5">
    <h1 className="text-3xl font-extrabold">Overview</h1>
    <p className="mt-3 text-sm text-[#68756e]">Imported members are counted from your Excel roster, including members who have not signed in. Member portal profiles and registered branches are shown separately.</p>
    <div className="my-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{labels.map((label, i) => {
      const result = results[i];
      const unavailable = result.status === "rejected" || !('count' in result.value) || Boolean(result.value.error);
      return <div key={label} className="rounded-2xl border bg-white p-5"><p className="text-sm">{label}</p><p className="mt-2 text-3xl font-extrabold">{unavailable ? "Unavailable" : result.status === "fulfilled" && 'count' in result.value ? result.value.count ?? 0 : "Unavailable"}</p></div>;
    })}</div>
    {emailResult.status==='fulfilled'&&'missingOrInvalid' in emailResult.value&&<p className="mb-6 rounded-xl bg-[#edf5ec] p-4 text-sm leading-6">All imported records remain in the member list. {emailResult.value.missingOrInvalid} records need a usable email and {emailResult.value.shared} share an email with another record. Those members can verify an individual email during registration before setting up their sign-in account. The profile count above is not the imported membership total.</p>}
    <PendingApprovals />
  </main>;
}
