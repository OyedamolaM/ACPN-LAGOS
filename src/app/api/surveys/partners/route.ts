import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const isText = (v: unknown): v is string => typeof v === "string" && v.length <= 3000;
const invalid = () => NextResponse.json({ error: "Review your answers and try again." }, { status: 400 });

export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b) return invalid();

  const company = typeof b.company_name === "string" ? b.company_name.trim() : "";
  const attended = b.attended_last_year;
  const rating = b.overall_rating;

  if (
    !company || company.length > 200 ||
    !["yes", "no"].includes(attended) ||
    (attended === "yes" && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) ||
    !["yes", "no", "maybe"].includes(b.attending_this_year) ||
    ![b.expectations, b.improvement_suggestion, b.company_suggestions].every(isText)
  ) return invalid();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ error: "Partner feedback is not available yet." }, { status: 503 });

  const db = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await db.from("partner_feedback_responses").insert({
    event_year: 2027,
    company_name: company,
    attended_last_year: attended === "yes",
    overall_rating: attended === "yes" ? rating : null,
    future_interest: b.attending_this_year, // same question as before, same column
    expectations: b.expectations,
    improvement_suggestion: b.improvement_suggestion,
    value_received: b.company_suggestions, // held this question's answers before
  });

  if (error) {
    console.error("Partner feedback insert failed:", error);
    return NextResponse.json({ error: "We couldn't save your feedback. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}