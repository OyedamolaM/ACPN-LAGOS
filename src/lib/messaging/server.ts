import "server-only";
import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type { Channel } from "./shared";

export function messagingDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Messaging worker requires server-side Supabase credentials.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export function siteUrl() {
  const url = new URL(process.env.APP_URL || "http://localhost:3000");
  return url.origin;
}
export function providerReadiness(): Record<Channel, boolean> {
  const common = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && (process.env.CRON_SECRET?.length ?? 0) >= 24 && process.env.APP_URL);
  const termii = Boolean(process.env.TERMII_API_KEY && process.env.TERMII_BASE_URL);
  return {
    email: common && Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM && (process.env.MESSAGING_WEBHOOK_SECRET?.length ?? 0) >= 24),
    sms: common && termii && Boolean(process.env.TERMII_SENDER_ID),
    whatsapp: common && Boolean(process.env.META_WHATSAPP_ACCESS_TOKEN && process.env.META_WHATSAPP_PHONE_NUMBER_ID && process.env.META_APP_SECRET && (process.env.META_WEBHOOK_VERIFY_TOKEN?.length ?? 0) >= 24),
  };
}
export function authorizedSecret(request: Request, secret: string | undefined) {
  if (!secret || secret.length < 24) return false;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function messagingError(error: unknown) {
  const failure = error as { code?: string; message?: string };
  console.error("Messaging request failed", { code: failure?.code });
  const schemaMissing = ["42P01", "42703", "PGRST202", "PGRST204", "PGRST205"].includes(failure?.code ?? "");
  return NextResponse.json({ error: schemaMissing
    ? "Apply any missing messaging migrations through 20270215000000_campaign_email_insert_grants.sql, then retry."
    : failure?.code === "42501"
      ? "The database denied this messaging action. Check the latest messaging migrations and administrator permissions."
    : "Messaging is temporarily unavailable. Check your database connection and retry." }, { status: 503 });
}
