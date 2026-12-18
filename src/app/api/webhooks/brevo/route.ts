import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizedSecret, messagingDatabase } from "@/lib/messaging/server";

const eventSchema = z.object({ event: z.string(), email: z.email(), "message-id": z.string().max(300).optional(), "X-Mailin-custom": z.string().max(300).optional() });
export async function POST(request: Request) {
  if (!authorizedSecret(request, process.env.MESSAGING_WEBHOOK_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const raw = await request.json();
    const events = z.array(eventSchema).max(100).safeParse(Array.isArray(raw) ? raw : [raw]);
    if (!events.success) return NextResponse.json({ error: "Invalid event" }, { status: 400 });
    const db = messagingDatabase();
    for (const event of events.data) {
      const customId = z.uuid().safeParse(event["X-Mailin-custom"]);
      let query = db.from("messaging_outbox").select("id,destination,status").eq("channel", "email").eq("destination", event.email.toLowerCase());
      if (customId.success) query = query.eq("id", customId.data);
      else if (event["message-id"]) query = query.eq("provider_id", event["message-id"]);
      else continue;
      const { data: item, error } = await query.maybeSingle();
      if (error) throw error;
      if (!item) continue;
      // One transaction records feedback, persists suppressions and evaluates a pause.
      // Duplicate reports do not inflate bounce or complaint counts.
      const { error: eventError } = await db.rpc("messaging_record_email_event", {
        outbox_id: item.id, report_email: event.email, event: event.event,
        provider_reference: event["message-id"] ?? null,
      });
      if (eventError) throw eventError;
    }
    return NextResponse.json({ received: true });
  } catch { return NextResponse.json({ error: "Could not save delivery report" }, { status: 503 }); }
}
