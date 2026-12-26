import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { messagingDatabase } from "@/lib/messaging/server";

export const runtime = "nodejs";

type TermiiReport = {
  message_id?: unknown;
  status?: unknown;
  cost?: unknown;
};

function signatureMatches(actual: string, rawBody: string, secret: string) {
  const supplied = actual.trim().replace(/^sha512=/i, "").toLowerCase();
  if (!/^[a-f0-9]{128}$/.test(supplied)) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  const suppliedBytes = Buffer.from(supplied, "hex");
  const expectedBytes = Buffer.from(expected, "hex");
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}

function deliveryStatus(value: unknown): "accepted" | "delivered" | "failed" | null {
  if (typeof value !== "string") return null;
  const status = value.toLowerCase().replace(/[\s_-]/g, "");
  if (status === "messagesent") return "accepted";
  if (status === "delivered") return "delivered";
  if (["messagefailed", "failed", "rejected", "expired", "dndactive", "dndactiveonphonenumber", "undelivered"].includes(status)) return "failed";
  return null;
}

export async function POST(request: Request) {
  const secret = process.env.TERMII_WEBHOOK_SECRET || process.env.TERMII_API_KEY;
  const signature = request.headers.get("x-termii-signature") ?? "";
  if (!secret) return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });

  const raw = await request.text();
  if (!signatureMatches(signature, raw, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let report: TermiiReport;
  try {
    report = JSON.parse(raw) as TermiiReport;
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }

  const status = deliveryStatus(report.status);
  if (typeof report.message_id !== "string" || !report.message_id || !status) {
    return NextResponse.json({ received: true, updated: 0 });
  }

  const db = messagingDatabase();
  const parsedCost = typeof report.cost === "number" || typeof report.cost === "string" ? Number(report.cost) : NaN;
  const updateValues: { status: string; error: string | null; updated_at: string; provider_cost?: number } = { status, error: status === "failed" ? `Termii: ${String(report.status).slice(0, 120)}` : null, updated_at: new Date().toISOString() };
  if (Number.isFinite(parsedCost) && parsedCost >= 0) updateValues.provider_cost = parsedCost;
  let update = db.from("messaging_outbox")
    .update(updateValues, { count: "exact" })
    .eq("channel", "sms")
    .eq("provider_id", report.message_id);

  // A delayed or duplicate report must not undo a delivered result.
  if (status === "accepted") update = update.in("status", ["sending", "accepted"]);
  else update = update.in("status", ["sending", "accepted"]);

  const { error, count } = await update;
  if (error) return NextResponse.json({ error: "Could not update delivery status." }, { status: 503 });
  return NextResponse.json({ received: true, updated: count ?? 0 });
}
