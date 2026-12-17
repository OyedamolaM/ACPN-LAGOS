import { NextResponse } from "next/server";
import { validateResponse } from "@/lib/survey";
import { savePreconferenceResponse } from "@/lib/supabase-admin";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please submit a valid response." }, { status: 400 });
  }
  if (!validateResponse(body)) {
    return NextResponse.json({ error: "Some answers are missing or invalid. Please review the survey." }, { status: 400 });
  }
  try {
    await savePreconferenceResponse(body);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "SUPABASE_NOT_CONFIGURED") {
      return NextResponse.json({ error: "Survey submissions are not available yet. Please check back soon." }, { status: 503 });
    }
    if (error instanceof Error && error.message === "SURVEY_SCHEMA_NOT_READY") {
      return NextResponse.json({ error: "The survey database has not been updated yet. Please contact the conference team and try again later." }, { status: 503 });
    }
    if (error instanceof Error && error.message === "SURVEY_PERMISSION_ERROR") {
      return NextResponse.json({ error: "The survey database is not accepting submissions. Please contact the conference team." }, { status: 503 });
    }
    if (error instanceof Error && error.message === "SURVEY_INVALID_DATA") {
      return NextResponse.json({ error: "Some answers could not be accepted. Please review your details and try again." }, { status: 400 });
    }
    return NextResponse.json({ error: "We couldn't save your response. Please try again." }, { status: 500 });
  }
}
