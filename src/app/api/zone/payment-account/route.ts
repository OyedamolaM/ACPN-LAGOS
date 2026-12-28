import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const input = z.object({ zone: z.string().min(1).optional(), owner: z.enum(["national", "lagos", "building"]).optional(), business_name: z.string().trim().min(3).max(100), bank_code: z.string().regex(/^\w{2,10}$/), account_number: z.string().regex(/^\d{10}$/) }).refine(value => Boolean(value.zone) !== Boolean(value.owner));
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function paystack(path: string, body?: unknown) {
  const response = await fetch(`https://api.paystack.co${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined, cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok || !result.status) throw new Error(result.message ?? "Paystack request failed.");
  return result.data;
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Sign in first.", 401);
  try {
    const banks = await paystack("/bank?country=nigeria") as { name: string; code: string }[];
    return NextResponse.json({ banks: banks.map(({ name, code }) => ({ name, code })) });
  } catch { return fail("Could not load the bank list.", 502); }
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Sign in first.", 401);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Check the business name, bank and 10-digit account number.");
  const { zone, owner: central, business_name, bank_code, account_number } = parsed.data;
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) {
    if (!zone) return fail("Only an administrator can set up this account.", 403);
    const { data: leader } = await supabase.from("member_zone_leaders").select("zone").eq("user_id", user.id).eq("zone", zone).eq("active", true).limit(1);
    if (!leader?.length) return fail("Only an approved executive of this zone can do this.", 403);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !process.env.PAYSTACK_SECRET_KEY) return fail("Payment setup is not configured.", 503);
  const db = createClient(url, key, { auth: { persistSession: false } });
  const owner = central ?? `zone:${zone}`;
  const { data: existing, error: readError } = await db.from("payment_accounts").select("owner").eq("owner", owner).maybeSingle();
  if (readError) return fail("Could not check the zone account.", 503);
  if (existing && !isAdmin) return fail("This zone already has an account. Ask an administrator to change it.", 409);
  try {
    const { account_name } = await paystack(`/bank/resolve?account_number=${account_number}&bank_code=${bank_code}`);
    // percentage_charge is the main account's share.
    const { subaccount_code } = await paystack("/subaccount", { business_name, settlement_bank: bank_code, account_number, percentage_charge: 0 });
    const { error } = await db.from("payment_accounts").upsert({ owner, business_name, account_name, account_last4: account_number.slice(-4), subaccount_code, created_by: user.id, status: "pending", approved_by: null });
    if (error) return fail(`Subaccount ${subaccount_code} was created but not saved. Send this code to an administrator.`, 500);
    return NextResponse.json({ account_name, status: "pending" });
  } catch (cause) {
    return fail(cause instanceof Error ? cause.message : "Could not create the subaccount.", 502);
  }
}
