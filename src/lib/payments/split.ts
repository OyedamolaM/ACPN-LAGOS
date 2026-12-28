import "server-only";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

// Every naira goes to a subaccount, so checkout is refused until each one needed is approved.
export async function buildSplit(shares: { owner: string; amount: number; fallback?: string }[]) {
  const { data, error } = await createSupabaseServiceClient().from("payment_accounts").select("owner,subaccount_code").eq("status", "approved");
  if (error) throw new Error("Payment accounts could not be read.");
  const codes = new Map((data ?? []).map(row => [String(row.owner).toLowerCase(), String(row.subaccount_code)]));
  const totals = new Map<string, number>();
  let lagos = "";
  for (const { owner, amount, fallback } of shares) {
    if (amount <= 0) continue;
    const code = codes.get(owner.toLowerCase()) ?? (fallback ? codes.get(fallback) : undefined);
    if (!code) throw new Error(`Online payment is not ready: the ${owner} bank account is not approved yet.`);
    totals.set(code, (totals.get(code) ?? 0) + amount);
    if (owner === "lagos") lagos = code;
  }
  const subaccounts = [...totals].map(([subaccount, share]) => ({ subaccount, share }));
  // The Lagos account pays Paystack's fee when it is in the payment; otherwise the largest share does.
  const bearer = lagos || [...subaccounts].sort((a, b) => b.share - a.share)[0]?.subaccount;
  return { type: "flat", bearer_type: "subaccount", bearer_subaccount: bearer, subaccounts };
}

export async function annualDuesSplit(paymentId: string) {
  const { data: p, error } = await createSupabaseServiceClient().from("member_dues_payments").select("zone,national_amount_kobo,state_amount_kobo,zonal_amount_kobo,building_levy_amount_kobo,additional_levies_amount_kobo,penalty_amount_kobo,levy_snapshot").eq("id", paymentId).single();
  if (error || !p) throw new Error("The payment could not be read.");
  const zonalExtras = ((p.levy_snapshot ?? []) as { scope: string; amount_kobo: number }[]).filter(levy => levy.scope === "zonal").reduce((sum, levy) => sum + levy.amount_kobo, 0);
  return buildSplit([
    { owner: "national", amount: p.national_amount_kobo },
    { owner: "lagos", amount: p.state_amount_kobo + p.penalty_amount_kobo + p.additional_levies_amount_kobo - zonalExtras },
    { owner: "building", amount: p.building_levy_amount_kobo, fallback: "lagos" },
    { owner: `zone:${p.zone}`, amount: p.zonal_amount_kobo + zonalExtras },
  ]);
}
