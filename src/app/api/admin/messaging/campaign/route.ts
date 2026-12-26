import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { messagingError, providerReadiness } from "@/lib/messaging/server";
import type { Channel } from "@/lib/messaging/shared";

export async function POST(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
    const parsed = z.object({ id: z.uuid(), action: z.enum(["preview", "launch", "cancel", "reschedule"]), expected_count: z.number().int().min(1).optional(), scheduled_at: z.iso.datetime({ offset: true }).optional() }).safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid campaign action." }, { status: 400 });
    if (parsed.data.action === "preview") {
      const { data, error } = await session.supabase.rpc("messaging_audience", { campaign: parsed.data.id });
      if (error) throw error;
      return NextResponse.json({ audience: data });
    }
    if (parsed.data.action === "reschedule") {
      if (!parsed.data.scheduled_at) return NextResponse.json({ error: "Choose a new time." }, { status: 400 });
      const { error } = await session.supabase.rpc("messaging_reschedule_campaign", { campaign: parsed.data.id, next_time: parsed.data.scheduled_at });
      if (error) throw error;
      return NextResponse.json({ updated: true });
    }
    if (parsed.data.action === "launch") {
      if (!parsed.data.expected_count) return NextResponse.json({ error: "Review the audience before scheduling." }, { status: 400 });
      const { data: health, error: healthError } = await session.supabase.from("messaging_worker_health").select("last_started_at").eq("id", true).maybeSingle();
      if (healthError) throw healthError;
      if (!health || Date.now() - new Date(health.last_started_at).getTime() > 300000) return NextResponse.json({ error: "The sending worker has not checked in recently. Enable the scheduler, then retry after its next run." }, { status: 409 });
      const { data: campaign, error } = await session.supabase.from("messaging_campaigns").select("channels").eq("id", parsed.data.id).single();
      if (error) throw error;
      const ready = providerReadiness();
      if (campaign.channels.some((channel: Channel) => !ready[channel])) return NextResponse.json({ error: "Configure the selected sending providers and background worker credentials before scheduling." }, { status: 409 });
    }
    const { data, error } = parsed.data.action === "launch"
      ? await session.supabase.rpc("messaging_launch_campaign", { campaign: parsed.data.id, expected_count: parsed.data.expected_count })
      : await session.supabase.rpc("messaging_cancel_campaign", { campaign: parsed.data.id });
    if (error) {
      if (error.code === "P0001") return NextResponse.json({ error: error.message }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ queued: data });
  } catch (error) { return messagingError(error); }
}
