import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error:"Admin sign-in required." }, { status:401 });
    const { supabase } = session;
    const url = new URL(request.url);
    const query = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
    const rating=Number(url.searchParams.get("rating"));
    const attend=url.searchParams.get("attend");
    let responseQuery=supabase.from("preconference_responses").select("id,submitted_at,full_name,email,phone,premise,zone,overall_rating,content_rating,speaker_rating,venue_rating,would_attend_again,improvement_areas,best_part,improvement_suggestion,topics_2027,expectations_2027,experience_feedback").order("submitted_at", { ascending: false }).limit(200);
    if(Number.isInteger(rating)&&rating>=1&&rating<=5)responseQuery=responseQuery.eq("overall_rating",rating);
    if(["Yes","Maybe","No"].includes(attend??""))responseQuery=responseQuery.eq("would_attend_again",attend!);
    const { data, error } = await responseQuery;
    if (error) throw error;
    const filtered = query ? (data ?? []).filter((row) => JSON.stringify(row).toLowerCase().includes(query.toLowerCase())) : data;
    const { count, error: countError } = await supabase.from("preconference_responses").select("id", { count: "exact", head: true });
    if (countError) throw countError;
    const { data: insights, error: insightsError } = await supabase.rpc("preconference_insights");
    if (insightsError || !insights) throw insightsError ?? new Error("Reporting unavailable");
    const { data: areaSummary, error: areaError } = await supabase.rpc("preconference_area_summary");
    if (areaError) throw areaError;
    return NextResponse.json({ responses: filtered, total: count ?? 0, sentiment: insights.sentiment, issues: insights.issues, areas: areaSummary ?? [] });
  } catch (e) {
    const failure = e && typeof e === "object" ? e as { code?: string; message?: string } : {};
    console.error("Admin response reporting failed", { code: failure.code, message: failure.message });
    let message = "Could not load responses. Check the server terminal for the database error, then retry.";
    if (failure.message === "SUPABASE_NOT_CONFIGURED") {
      message = "Admin reporting is not configured yet.";
    } else if (["PGRST202", "PGRST204", "PGRST205", "42P01", "42703", "42883"].includes(failure.code ?? "")) {
      message = "The feedback database is missing a required table, column or reporting function. Apply any pending Supabase migrations in filename order, including 20270203000000_feedback_reporting.sql, 20270204000000_preconference_member_details.sql and 20270205000000_member_experience_feedback.sql, then retry.";
    } else if (["42501", "PGRST301"].includes(failure.code ?? "")) {
      message = "Your account could not access feedback reporting. Sign in again and check that your admin role and database permissions are configured.";
    } else if (/fetch failed|network|timeout/i.test(failure.message ?? "")) {
      message = "Could not connect to Supabase. Check your internet connection and that your Supabase project is available, then retry.";
    }
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
