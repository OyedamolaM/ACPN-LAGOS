import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { PreconferenceResponse } from "@/lib/survey";

export async function savePreconferenceResponse(response: PreconferenceResponse) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("SUPABASE_NOT_CONFIGURED");

  // Use the public anon key on the server; database RLS remains the security boundary.
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { full_name, email, phone, premise, zone, overall_rating, content_rating, speaker_rating, venue_rating, would_attend_again,
    improvement_areas, best_part, improvement_suggestion, topics_2027, expectations_2027, experience_feedback } = response;
  const { error } = await supabase.from("preconference_responses").insert({ full_name: full_name.trim(), email: email.trim(), phone: phone.trim(), premise: premise.trim(), zone: zone.trim(), overall_rating, content_rating,
    speaker_rating, venue_rating, would_attend_again, improvement_areas, best_part,
    improvement_suggestion, topics_2027, expectations_2027, experience_feedback });
  if (error) {
    console.error("Pre-conference submission failed", { code: error.code, message: error.message });
    if (["PGRST204", "PGRST205", "42P01", "42703"].includes(error.code)) throw new Error("SURVEY_SCHEMA_NOT_READY");
    if (["42501", "PGRST301"].includes(error.code)) throw new Error("SURVEY_PERMISSION_ERROR");
    if (["23514", "23502", "22P02"].includes(error.code)) throw new Error("SURVEY_INVALID_DATA");
    throw new Error("RESPONSE_SAVE_FAILED");
  }
}
