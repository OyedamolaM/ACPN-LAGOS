import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getPaystackSecret } from "@/lib/payments/paystack";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const secret = getPaystackSecret(); const signature = request.headers.get("x-paystack-signature");
    if (!signature) return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
    const body = await request.text(); const expected = createHmac("sha512", secret).update(body).digest(); const received = Buffer.from(signature, "hex");
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
    const event = JSON.parse(body) as { event?: string; data?: { status?: string; reference?: string; amount?: number; currency?: string; id?: string | number } };
    if (event.event !== "charge.success" || !event.data?.reference) return NextResponse.json({ received: true });
    if (event.data.status !== "success" || !event.data.id || !event.data.amount || !event.data.currency) return NextResponse.json({ received: true });
    const admin = createSupabaseServiceClient();
    const { data: eventPayment } = await admin.from("member_event_payments").select("id").eq("provider_reference",event.data.reference).maybeSingle();
    const rpc=event.data.reference.startsWith("ACPNL-")?"confirm_levy_payment":eventPayment?"confirm_paystack_member_event_payment":"confirm_paystack_dues_payment";
    const { error } = await admin.rpc(rpc, { provider_ref: event.data.reference, provider_txn: String(event.data.id), verified_amount: event.data.amount, verified_currency: event.data.currency });
    if (error) return NextResponse.json({ error: "Payment confirmation failed." }, { status: 500 });
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Webhook could not be processed." }, { status: 503 });
  }
}
