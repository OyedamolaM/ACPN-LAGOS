import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { messagingError } from "@/lib/messaging/server";

export async function GET(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
    const params = new URL(request.url).searchParams;
    const id = z.uuid().safeParse(params.get("id"));
    const page = z.coerce.number().int().min(0).max(10000).safeParse(params.get("page") || "0");
    if (!id.success || !page.success) return NextResponse.json({ error: "Invalid results request." }, { status: 400 });
    const [{ data, error }, { data: smsCost, error: smsCostError }] = await Promise.all([
      session.supabase.from("messaging_outbox").select("id,full_name,channel,destination,status,error,updated_at,provider_cost", { count: "exact" }).eq("campaign_id", id.data).order("id").range(page.data * 100, page.data * 100 + 100),
      session.supabase.rpc("messaging_sms_cost_summary", { target_campaign: id.data }),
    ]);
    if (error) throw error;
    if (smsCostError) throw smsCostError;
    return NextResponse.json({ results: (data ?? []).slice(0, 100), hasMore: (data ?? []).length > 100, sms_cost_summary: smsCost }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return messagingError(error); }
}
