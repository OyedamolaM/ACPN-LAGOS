"use client";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Levy = { id: string; name: string; zone: string; amount_kobo: number; membership_year: number; practice_types: string[]; frequency: string };
type Branch = { id: string; premise_name: string; zone: string; practice_type: string; status: string };
type Paid = { pharmacy_id: string; levy_id: string; period: string };
const money = (kobo: number) => `₦${(kobo / 100).toLocaleString("en-NG")}`;

export function MonthlyDues({ userId }: { userId: string }) {
  const [levies, setLevies] = useState<Levy[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [paid, setPaid] = useState<Paid[]>([]);
  const [months, setMonths] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void (async () => {
    const client = createSupabaseBrowserClient();
    const [l, b, p] = await Promise.all([
      client.from("member_dues_levies").select("id,name,zone,amount_kobo,membership_year,practice_types,frequency").eq("frequency", "monthly").eq("active", true),
      client.from("member_pharmacies").select("id,premise_name,zone,practice_type,status").eq("owner_user_id", userId).in("status", ["active", "pending_review"]),
      client.from("member_levy_payments").select("pharmacy_id,levy_id,period").eq("user_id", userId).eq("status", "paid"),
    ]);
    if (l.error || b.error || p.error) return setMessage("Could not load monthly dues.");
    setLevies(l.data as Levy[]); setBranches(b.data as Branch[]); setPaid(p.data as Paid[]);
  })(); }, [userId]);
  async function pay(pharmacyId: string, levyId: string, month: string) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/member/dues/levy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pharmacyId, levyId, month }) });
      const result = await response.json();
      if (response.ok) window.location.assign(result.authorizationUrl); else setMessage(result.error);
    } catch { setMessage("Could not start the payment."); } finally { setBusy(false); }
  }
  const due = branches.flatMap(branch => levies.filter(levy => levy.zone.toLowerCase() === branch.zone.trim().toLowerCase() && levy.practice_types.includes(branch.practice_type)).map(levy => ({ branch, levy, key: branch.id + levy.id })));
  if (!due.length && !message) return null;
  return <section className="mx-auto my-6 max-w-3xl rounded-2xl border border-[#e4e9e1] bg-white p-5 text-sm">
    <h2 className="font-extrabold">Monthly zonal dues</h2>
    {message && <p role="alert" className="mt-2 text-[#9f422e]">{message}</p>}
    {due.map(({ branch, levy, key }) => {
      const settled = paid.filter(item => item.pharmacy_id === branch.id && item.levy_id === levy.id).map(item => item.period.slice(0, 7)).sort();
      const month = months[key] ?? "";
      return <div key={key} className="mt-3 border-t pt-3">
        <p><strong>{levy.name}</strong> · {branch.premise_name} · {money(levy.amount_kobo)}</p>
        <p className="text-[#68756e]">Paid months: {settled.join(", ") || "none"}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input type="month" aria-label="Month to pay" min={`${levy.membership_year}-01`} max={`${levy.membership_year}-12`} value={month} onChange={event => setMonths(current => ({ ...current, [key]: event.target.value }))} className="rounded-xl border p-2" />
          <button type="button" disabled={busy || !month || settled.includes(month)} onClick={() => void pay(branch.id, levy.id, month)} className="rounded-full bg-[#126b4a] px-4 py-2 font-bold text-white disabled:opacity-50">Pay</button>
        </div>
      </div>;
    })}
  </section>;
}
