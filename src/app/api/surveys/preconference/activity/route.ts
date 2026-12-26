import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

const eventSchema = z.object({
  sessionId: z.string().uuid(),
  event: z.enum(["visit", "start", "complete"]),
});

export async function POST(request: Request) {
  const parsed = eventSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid activity." }, { status: 400 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ error: "Activity tracking is unavailable." }, { status: 503 });

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await supabase.rpc("record_preconference_survey_activity", {
    p_session_id: parsed.data.sessionId,
    p_event: parsed.data.event,
  });
  if (error) {
    console.error("Preconference activity tracking failed", { code: error.code, message: error.message });
    return NextResponse.json({ error: "Activity tracking is unavailable." }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
