import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { messagingDatabase } from "@/lib/messaging/server";

export const runtime = "nodejs";

type MetaMessage = {
  id?: unknown;
  from?: unknown;
  type?: unknown;
  text?: { body?: unknown };
  button?: { text?: unknown; payload?: unknown };
  interactive?: { button_reply?: { title?: unknown; id?: unknown }; list_reply?: { title?: unknown; id?: unknown } };
};
type MetaValue = {
  metadata?: { phone_number_id?: unknown };
  statuses?: unknown[];
  messages?: MetaMessage[];
};

function getIncomingText(message: MetaMessage) {
  const text = message.text?.body ?? message.button?.text ?? message.button?.payload ??
    message.interactive?.button_reply?.title ?? message.interactive?.button_reply?.id ??
    message.interactive?.list_reply?.title ?? message.interactive?.list_reply?.id;
  return typeof text === "string" ? text.trim().toLowerCase() : "";
}

function getReply(text: string) {
  if (/\b(stop|unsubscribe|unsub)\b/.test(text)) return { stop: true, text: "You have been unsubscribed from ACPN Lagos WhatsApp conference updates." };
  if (/\b(venue|location|where)\b/.test(text)) return { stop: false, text: "ACPN Lagos CEC 2027 is March 16–18, 2027, at 10 Degrees Events Centre, Oregun, Lagos." };
  if (/\b(schedule|programme|program|agenda)\b/.test(text)) return { stop: false, text: "The detailed ACPN Lagos CEC 2027 programme will be shared closer to the conference." };
  if (/\b(register|registration|sign up)\b/.test(text)) return { stop: false, text: "Registration details for ACPN Lagos CEC 2027 will be shared by the ACPN Lagos Secretariat. Reply VENUE for event location or STOP to opt out of WhatsApp updates." };
  return { stop: false, text: "Thanks for contacting ACPN Lagos about CEC 2027. Reply VENUE for dates and location, SCHEDULE for programme updates, REGISTER for registration information, or STOP to opt out of WhatsApp updates." };
}

async function sendTextReply(to: string, text: string) {
  const token = process.env.META_WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.META_WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.META_WHATSAPP_GRAPH_VERSION || "v24.0";
  if (!token || !phoneId) throw new Error("Meta WhatsApp credentials are not configured.");
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { body: text } }),
    signal: AbortSignal.timeout(12_000),
  });
  const result = await response.json().catch(() => null) as { messages?: { id?: string }[] } | null;
  if (!response.ok) throw new Error("Meta did not accept the inbound reply.");
  return result?.messages?.[0]?.id ?? null;
}

async function processIncoming(db: ReturnType<typeof messagingDatabase>, value: MetaValue, message: MetaMessage) {
  const configuredPhoneId = process.env.META_WHATSAPP_PHONE_NUMBER_ID;
  if (!configuredPhoneId || value.metadata?.phone_number_id !== configuredPhoneId || typeof message.id !== "string" || typeof message.from !== "string") return false;
  const sender = message.from.replace(/\D/g, "");
  if (!/^[1-9][0-9]{6,14}$/.test(sender)) return false;
  const content = getIncomingText(message);
  const reply = getReply(content);
  const { error: claimError } = await db.from("messaging_meta_inbound_events").insert({
    message_id: message.id,
    sender_phone: sender,
    status: "processing",
    reply_text: reply.text,
  });
  if (claimError?.code === "23505") return false;
  if (claimError) throw claimError;

  if (reply.stop) {
    const { error } = await db.from("messaging_suppressions").upsert(
      { channel: "whatsapp", destination: sender },
      { onConflict: "channel,destination", ignoreDuplicates: true },
    );
    if (error) {
      await db.from("messaging_meta_inbound_events").update({ status: "review", updated_at: new Date().toISOString() }).eq("message_id", message.id);
      throw error;
    }
    const { data: contacts, error: contactsError } = await db.from("messaging_contacts").select("id,channels").eq("phone", sender);
    if (contactsError) {
      await db.from("messaging_meta_inbound_events").update({ status: "review", updated_at: new Date().toISOString() }).eq("message_id", message.id);
      throw contactsError;
    }
    for (const contact of contacts ?? []) {
      const { error: preferenceError } = await db.from("messaging_contacts").update({ channels: (contact.channels as string[]).filter(channel => channel !== "whatsapp"), updated_at: new Date().toISOString() }).eq("id", contact.id);
      if (preferenceError) {
        await db.from("messaging_meta_inbound_events").update({ status: "review", updated_at: new Date().toISOString() }).eq("message_id", message.id);
        throw preferenceError;
      }
    }
  }

  try {
    const providerId = await sendTextReply(sender, reply.text);
    const { error } = await db.from("messaging_meta_inbound_events").update({ status: "sent", provider_id: providerId, updated_at: new Date().toISOString() }).eq("message_id", message.id);
    if (error) throw error;
  } catch {
    await db.from("messaging_meta_inbound_events").update({ status: "review", updated_at: new Date().toISOString() }).eq("message_id", message.id);
    return false;
  }
  return true;
}

function equalSecret(actual: string, expected: string | undefined) {
  if (!expected) return false;
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge");
  if (mode !== "subscribe" || !challenge || !equalSecret(token, process.env.META_WEBHOOK_VERIFY_TOKEN)) {
    return NextResponse.json({ error: "Webhook verification failed." }, { status: 403 });
  }
  return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

export async function POST(request: Request) {
  const appSecret = process.env.META_APP_SECRET;
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  if (!appSecret || !/^sha256=[a-f0-9]{64}$/i.test(signature)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }
  const raw = await request.text();
  const expected = `sha256=${createHmac("sha256", appSecret).update(raw).digest("hex")}`;
  if (!equalSecret(signature, expected)) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });

  try {
    const body: unknown = JSON.parse(raw);
    if (!body || typeof body !== "object" || !("entry" in body) || !Array.isArray(body.entry)) {
      return NextResponse.json({ received: true });
    }
    if ("object" in body && body.object !== "whatsapp_business_account") return NextResponse.json({ received: true });
    const changes = body.entry.flatMap((entry: { changes?: { value?: MetaValue }[] }) => entry.changes ?? []);
    const statuses = changes.flatMap(change => change.value?.statuses ?? []);
    const db = messagingDatabase();
    let processed = 0;
    let inboundFailure = false;
    for (const change of changes) {
      const value = change.value;
      for (const message of value?.messages ?? []) {
        try {
          if (await processIncoming(db, value!, message)) processed += 1;
        } catch {
          inboundFailure = true;
        }
      }
    }
    for (const value of statuses) {
      if (!value || typeof value !== "object") continue;
      const report = value as { id?: unknown; status?: unknown; errors?: { title?: string; message?: string; code?: number }[] };
      if (typeof report.id !== "string" || !["sent", "delivered", "read", "failed"].includes(String(report.status))) continue;
      const status = report.status === "failed" ? "failed" : report.status === "delivered" || report.status === "read" ? "delivered" : "accepted";
      const error = status === "failed" ? report.errors?.map(item => item.title || item.message || String(item.code ?? "")).filter(Boolean).join("; ").slice(0, 500) || "Meta reported delivery failure." : null;
      let update = db.from("messaging_outbox").update({ status, error, updated_at: new Date().toISOString() }, { count: "exact" })
        .eq("channel", "whatsapp").eq("provider_id", report.id);
      if (status === "accepted") update = update.in("status", ["sending", "accepted"]);
      else if (status === "failed") update = update.in("status", ["sending", "accepted", "failed"]);
      const { error: updateError, count } = await update;
      if (updateError) throw updateError;
      processed += count ?? 0;
    }
    return NextResponse.json({ received: true, processed }, { status: inboundFailure ? 503 : 200 });
  } catch {
    return NextResponse.json({ error: "Could not process webhook." }, { status: 400 });
  }
}
