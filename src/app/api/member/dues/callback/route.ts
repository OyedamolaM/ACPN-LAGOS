import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { verifyPaystackTransaction } from "@/lib/payments/paystack";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const reference = new URL(request.url).searchParams.get("reference") ?? "";
  const session = await getMemberSession();
  if (!session) return NextResponse.redirect(new URL("/member/login", origin));
  if (!reference || reference.length > 100) return NextResponse.redirect(new URL("/member/dues?payment=invalid", origin));
  const { data: ownedPayment } = await session.supabase.from("member_dues_payments").select("id,status").eq("provider_reference", reference).maybeSingle();
  if (!ownedPayment) return NextResponse.redirect(new URL("/member/dues?payment=not-found", origin));
  try {
    const verified = await verifyPaystackTransaction(reference);
    if (verified.reference !== reference) throw new Error("PAYMENT_NOT_CONFIRMED");
    const admin = createSupabaseServiceClient();
    if (["failed", "abandoned", "reversed"].includes(verified.status ?? "")) {
      await admin.rpc("fail_paystack_dues_payment", { provider_ref: reference, provider_status: verified.status });
      return NextResponse.redirect(new URL("/member/dues?payment=failed", origin));
    }
    if (verified.status !== "success" || !verified.id || !verified.amount || !verified.currency) throw new Error("PAYMENT_NOT_CONFIRMED");
    const { error } = await admin.rpc("confirm_paystack_dues_payment", { provider_ref: reference, provider_txn: String(verified.id), verified_amount: verified.amount, verified_currency: verified.currency });
    if (error) throw new Error("PAYMENT_NOT_CONFIRMED");
    return NextResponse.redirect(new URL("/member/dues?payment=success", origin));
  } catch {
    return NextResponse.redirect(new URL("/member/dues?payment=not-confirmed", origin));
  }
}
