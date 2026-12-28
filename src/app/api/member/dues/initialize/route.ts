import { NextResponse } from "next/server";
import { z } from "zod";
import { getMemberSession } from "@/lib/member-auth";
import { annualDuesSplit } from "@/lib/payments/split";
import { initializePaystackTransaction } from "@/lib/payments/paystack";

const inputSchema = z.object({ membershipYear: z.number().int().min(2026).max(2100), pharmacyId: z.string().uuid(), method: z.enum(["paystack", "manual_transfer", "pos"]) });
export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await getMemberSession();
  if (!session) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  try {
    const body: unknown = await request.json(); const input = inputSchema.safeParse(body);
    if (!input.success) return NextResponse.json({ error: "Choose a valid dues year and payment method." }, { status: 400 });
    if (input.data.method === "paystack" && !process.env.PAYSTACK_SECRET_KEY) return NextResponse.json({ error: "Online card and transfer checkout is not configured yet. Use manual transfer or POS and submit proof." }, { status: 503 });
    const { data, error } = await session.supabase.rpc("create_member_dues_payment", { rate_year: input.data.membershipYear, payment_kind: input.data.method, target_pharmacy: input.data.pharmacyId });
    if (error || !data) return NextResponse.json({ error: error?.message ?? "Could not prepare this dues payment." }, { status: 400 });
    if (input.data.method !== "paystack") return NextResponse.json({ paymentId: data.payment_id, amountKobo: data.amount_kobo, reference: data.reference, method: input.data.method });
    try {
      const split = await annualDuesSplit(data.payment_id);
      const authorizationUrl = await initializePaystackTransaction({ split, email: data.email, amount: data.amount_kobo, reference: data.reference, callbackUrl: `${new URL(request.url).origin}/api/member/dues/callback`, paymentId: data.payment_id });
      return NextResponse.json({ authorizationUrl });
    } catch (cause) {
      await session.supabase.rpc("fail_member_dues_payment", { payment: data.payment_id, failure_reason: "paystack_initialization_failed" });
      return NextResponse.json({ error: cause instanceof Error && cause.message.startsWith("Online payment") ? cause.message : "Paystack could not start checkout. You can try again." }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: "Dues checkout is temporarily unavailable." }, { status: 503 });
  }
}
