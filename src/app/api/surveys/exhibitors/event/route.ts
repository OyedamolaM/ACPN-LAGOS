import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isEventSurveyOpen } from "@/lib/survey-availability";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || (body.stage !== "during" && body.stage !== "post")) return NextResponse.json({ error: "Choose a valid survey." }, { status: 400 });
  if (!isEventSurveyOpen(body.stage)) return NextResponse.json({ error: "This survey is not available right now." }, { status: 403 });
  const required = (value: unknown, limit: number) => typeof value === "string" && value.trim().length > 0 && value.length <= limit;
  if (!required(body.organization, 200) || !required(body.contact_name, 150) || !required(body.email, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) || !required(body.phone, 30) || !/^[+\d\s().-]+$/.test(body.phone.trim()) || body.phone.replace(/\D/g, "").length < 7 || !Number.isInteger(body.overall_rating) || body.overall_rating < 1 || body.overall_rating > 5 || typeof body.comment !== "string" || body.comment.length > 3000 || typeof body.suggestion !== "string" || body.suggestion.length > 3000) return NextResponse.json({ error: "Please review your details and answers." }, { status: 400 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ error: "Survey submissions are not available yet." }, { status: 503 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await db.from("exhibitor_event_responses").insert({ stage: body.stage, organization: body.organization.trim(), contact_name: body.contact_name.trim(), email: body.email.trim(), phone: body.phone.trim(), overall_rating: body.overall_rating, comment: body.comment, suggestion: body.suggestion });
  if (error) { console.error("Exhibitor event submission failed", { code: error.code }); return NextResponse.json({ error: "We couldn't save your response. Please try again." }, { status: 500 }); }
  return NextResponse.json({ ok: true }, { status: 201 });
}
