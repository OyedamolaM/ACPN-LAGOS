import { NextResponse } from "next/server";
import { authorizedSecret, messagingDatabase, providerReadiness } from "@/lib/messaging/server";
import { sendMessage, SendFailure, termiiDelivery, type SendItem } from "@/lib/messaging/providers";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!authorizedSecret(request, process.env.CRON_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const db = messagingDatabase();
    const { error: healthError } = await db.from("messaging_worker_health").upsert({ id: true, last_started_at: new Date().toISOString() });
    if (healthError) throw healthError;
    // Fail before contacting a provider if the email-controls migration is missing.
    const { error: controlsError } = await db.rpc("messaging_email_refresh");
    if (controlsError) throw controlsError;
    const { error: batchError } = await db.rpc("messaging_email_check_batch");
    if (batchError) throw batchError;
    const { error: duesReminderError } = await db.rpc("member_dues_queue_reminders", {
      whatsapp_template: process.env.DUES_REMINDER_WHATSAPP_TEMPLATE_NAME || "",
      whatsapp_language: process.env.DUES_REMINDER_WHATSAPP_TEMPLATE_LANGUAGE || "en_US",
    });
    if (duesReminderError) throw duesReminderError;
    const deadline = Date.now() + 42000;
    let processed = 0;
    const ready = providerReadiness();
    // Claims are durable. A timed-out worker never blindly resends a stale claim.
    while (processed < 20 && Date.now() < deadline) {
      const { data, error } = await db.rpc("messaging_claim_one");
      if (error) throw error;
      const item = data?.[0] as (SendItem & { campaign_id: string; contact_id: string; attempts: number }) | undefined;
      if (!item) break;
      const { data: campaign, error: campaignError } = await db.from("messaging_campaigns").select("subject,body,email_banner_url,email_cta_label,email_cta_url,whatsapp_template_name,whatsapp_template_language,whatsapp_variables,status").eq("id", item.campaign_id).single();
      const { data: contact, error: contactError } = await db.from("messaging_contacts").select("unsubscribe_token,channels").eq("id", item.contact_id).single();
      const { data: suppressed, error: suppressionError } = await db.from("messaging_suppressions").select("channel").eq("channel", item.channel).eq("destination", item.destination).maybeSingle();
      let status = "accepted";
      let providerId: string | null = null;
      let failure: string | null = null;
      if (campaignError || contactError || suppressionError) throw campaignError || contactError || suppressionError;
      if (campaign.status === "cancelled") status = "cancelled";
      else if (suppressed || !contact.channels.includes(item.channel)) status = "suppressed";
      else if (!ready[item.channel]) { status = "pending"; failure = "Provider configuration incomplete."; }
      else {
        try { providerId = await sendMessage(item, campaign, contact.unsubscribe_token); }
        catch (error) {
          status = error instanceof SendFailure ? error.disposition : "review";
          failure = error instanceof SendFailure ? error.message : "Unexpected send failure; check provider before resending.";
          if (status === "pending" && item.attempts >= 5) status = "failed";
        }
      }
      const { error: updateError } = await db.from("messaging_outbox").update({ status, provider_id: providerId,
        ...(item.channel === "email" && providerId ? { email_submitted_at: new Date().toISOString() } : {}),
        error: failure, updated_at: new Date().toISOString(), available_at: new Date(Date.now() + 300000).toISOString() }).eq("id", item.id).eq("status", "sending");
      if (updateError) throw updateError;
      processed++;
    }
    // Rotate delivery checks so one pending record cannot starve the remainder.
    if (Date.now() < deadline && process.env.TERMII_API_KEY) {
      const { data: tracking, error } = await db.from("messaging_outbox").select("id,provider_id").eq("status", "accepted").eq("channel", "sms").order("updated_at").limit(3);
      if (error) throw error;
      for (const item of tracking ?? []) {
        if (Date.now() >= deadline || !item.provider_id) break;
        let status: string | null = null;
        try { status = await termiiDelivery(item.provider_id); } catch { /* Retain accepted until a confirmed report arrives. */ }
        const { error: updateError } = await db.from("messaging_outbox").update({ ...(status ? { status } : {}), updated_at: new Date().toISOString() }).eq("id", item.id).eq("status", "accepted");
        if (updateError) throw updateError;
      }
    }
    const { error: finishError } = await db.rpc("messaging_finish_campaigns");
    if (finishError) throw finishError;
    return NextResponse.json({ processed });
  } catch {
    console.error("Messaging worker failed; inspect queue and server configuration.");
    return NextResponse.json({ error: "Worker unavailable. Check configuration and migrations." }, { status: 503 });
  }
}

// Supports Vercel Cron or an external scheduler. Bearer authentication is required.
export const GET = POST;
