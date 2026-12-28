"use client";

import { useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Payment = { id: string; user_id: string; payer_email: string; membership_year: number; zone: string; status: string; provider_reference: string };
type Branch = { id: string; owner_user_id: string; premise_name: string; premise_address: string; zone: string };

export function LegacyDuesReconciliation() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const sb = createSupabaseBrowserClient();
      const result = await sb.from("member_dues_payments").select("id,user_id,payer_email,membership_year,zone,status,provider_reference").is("pharmacy_id", null).in("status", ["pending", "manual_pending", "paid"]).order("created_at").limit(100);
      if (result.error) throw result.error;
      const rows = (result.data ?? []) as Payment[];
      const owners = [...new Set(rows.map(row => row.user_id))];
      let records: Branch[] = [];
      if (owners.length) {
        const { data, error: branchError } = await sb.from("member_pharmacies").select("id,owner_user_id,premise_name,premise_address,zone").in("owner_user_id", owners).limit(1000);
        if (branchError) throw branchError;
        records = (data ?? []) as Branch[];
      }
      setPayments(rows); setBranches(records); setError("");
    } catch { setError("Could not load unassigned dues payments. Apply the branch dues migration and check administrator access."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function assign(payment: Payment) {
    setBusy(payment.id); setError(""); setNotice("");
    try {
      const { error: requestError } = await createSupabaseBrowserClient().rpc("admin_assign_legacy_dues_branch", { payment: payment.id, target_pharmacy: choices[payment.id] });
      if (requestError) throw requestError;
      setNotice("Payment assigned to the branch. The change has been recorded in the payment audit.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not assign this payment. Check the branch and payment details."); }
    finally { setBusy(""); }
  }

  return <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
    <h2 className="text-lg font-extrabold">Earlier payments requiring a branch</h2>
    <p className="mt-1 text-sm leading-6 text-[#68756e]">Match each earlier payment to the correct branch after checking its details. A member cannot start a new payment for that year until these records are assigned.</p>
    {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-xl bg-[#f0f6ee] p-3 text-sm text-[#315942]">{notice}</p>}
    {loading ? <p className="mt-4 text-sm">Loading payments…</p> : payments.length === 0 ? <p className="mt-4 text-sm text-[#68756e]">No earlier payments need a branch assignment.</p> : <div className="mt-4 space-y-3">{payments.map(payment => {
      const options = branches.filter(branch => branch.owner_user_id === payment.user_id && branch.zone.trim().toLowerCase() === payment.zone.trim().toLowerCase());
      return <article key={payment.id} className="rounded-2xl border border-[#e4e9e1] p-4"><p className="font-bold">{payment.payer_email} · {payment.membership_year} · {payment.zone}</p><p className="mt-1 text-xs text-[#68756e]">{payment.status.replaceAll("_", " ")} · {payment.provider_reference}</p><div className="mt-3 flex flex-wrap gap-2"><select aria-label={`Branch for ${payment.provider_reference}`} value={choices[payment.id] ?? ""} onChange={e => setChoices(current => ({ ...current, [payment.id]: e.target.value }))} className="min-w-0 flex-1 rounded-xl border border-[#dfe6df] bg-white p-3 text-sm"><option value="">Select the matching branch</option>{options.map(branch => <option key={branch.id} value={branch.id}>{branch.premise_name} — {branch.premise_address}</option>)}</select><button disabled={!choices[payment.id] || !!busy} onClick={() => void assign(payment)} className="rounded-full bg-[#126b4a] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy === payment.id ? "Assigning…" : "Assign branch"}</button></div>{!options.length && <p className="mt-2 text-xs text-[#9f422e]">No branch in this payment’s zone is registered to this member. Investigate before assigning.</p>}</article>;
    })}</div>}
    {payments.length === 100 && <p className="mt-3 text-xs text-[#68756e]">Showing the first 100 records. Assign records to see the next group.</p>}
  </section>;
}
