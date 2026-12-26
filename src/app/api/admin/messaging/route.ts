import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { campaignSchema } from "@/lib/messaging/shared";
import { messagingError, providerReadiness } from "@/lib/messaging/server";
import { termiiWalletBalance } from "@/lib/messaging/providers";

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
    const [{ data, error }, { data: email, error: emailError }, { data: batch, error: batchError }] = await Promise.all([
      session.supabase.rpc("messaging_overview"), session.supabase.rpc("messaging_email_status"),
      session.supabase.rpc("messaging_email_batch_status"),
    ]);
    if (error) throw error;
    if (emailError) throw emailError;
    if (batchError) throw batchError;
    const workerReady = Boolean(data.worker_last_seen && Date.now() - new Date(data.worker_last_seen).getTime() < 300000);
    const wallet = await termiiWalletBalance().catch(() => null);
    const smsRate = Number(process.env.TERMII_SMS_PRICE_PER_PART_NGN);
    return NextResponse.json({ ...data, email_controls: email ? { ...email, batch } : null, providers: providerReadiness(), worker_ready: workerReady, termii_wallet: wallet, termii_sms_price_per_part: wallet?.currency === "NGN" && Number.isFinite(smsRate) && smsRate > 0 ? smsRate : null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return messagingError(error); }
}

export async function POST(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
    const parsed = campaignSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    const { data, error } = await session.supabase.from("messaging_campaigns").insert(parsed.data).select("id").single();
    if (error) throw error;
    return NextResponse.json(data, { status: 201 });
  } catch (error) { return messagingError(error); }
}

export async function PUT(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Please sign in as an administrator." }, { status: 401 });
    const parsed = campaignSchema.extend({ id: z.uuid() }).safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    const { id, ...values } = parsed.data;
    const { data, error } = await session.supabase.from("messaging_campaigns").update(values).eq("id", id).eq("status", "draft").select("id").single();
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) { return messagingError(error); }
}
