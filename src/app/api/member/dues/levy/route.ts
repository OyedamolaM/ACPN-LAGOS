import { NextResponse } from "next/server";
import { z } from "zod";
import { getMemberSession } from "@/lib/member-auth";
import { initializePaystackTransaction, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { buildSplit } from "@/lib/payments/split";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
const input = z.object({ pharmacyId: z.string().uuid(), levyId: z.string().uuid(), month: z.string().regex(/^\d{4}-\d{2}$/) });

export async function POST(request: Request) {
  const session = await getMemberSession();
  if (!session) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a branch, levy and month." }, { status: 400 });
  const { data, error } = await session.supabase.rpc("create_levy_payment", { target_pharmacy: parsed.data.pharmacyId, target_levy: parsed.data.levyId, month: `${parsed.data.month}-01` });
  if (error || !data) return NextResponse.json({ error: error?.message ?? "Could not prepare the payment." }, { status: 400 });
  try {
    const split = await buildSplit([{ owner: `zone:${data.zone}`, amount: data.amount_kobo }]);
    const authorizationUrl = await initializePaystackTransaction({ email: data.email, amount: data.amount_kobo, reference: data.reference, callbackUrl: `${new URL(request.url).origin}/api/member/dues/levy`, paymentId: data.payment_id, split });
    return NextResponse.json({ authorizationUrl });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error && cause.message.startsWith("Online payment") ? cause.message : "Paystack could not start checkout." }, { status: 502 });
  }
}

export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  const reference = searchParams.get("reference") ?? "";
  const back = (state: string) => NextResponse.redirect(new URL(`/member/dues?payment=${state}`, origin));
  const session = await getMemberSession();
  if (!session) return NextResponse.redirect(new URL("/member/login", origin));
  const { data: owned } = await session.supabase.from("member_levy_payments").select("id").eq("provider_reference", reference).maybeSingle();
  if (!owned) return back("not-found");
  try {
    const verified = await verifyPaystackTransaction(reference);
    if (verified.reference !== reference || verified.status !== "success" || !verified.id || !verified.amount || !verified.currency) return back("not-confirmed");
    const { error } = await createSupabaseServiceClient().rpc("confirm_levy_payment", { provider_ref: reference, provider_txn: String(verified.id), verified_amount: verified.amount, verified_currency: verified.currency });
    return back(error ? "not-confirmed" : "success");
  } catch { return back("not-confirmed"); }
}
