import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";

const PAGE_SIZE = 500;

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
  const offsetValue = Number(new URL(request.url).searchParams.get("offset") ?? "0");
  const offset = Number.isSafeInteger(offsetValue) ? Math.max(0, offsetValue) : 0;
  const [during, post] = await Promise.all([
    session.supabase.from("during_conference_responses")
      .select("id,submitted_at,full_name,email,phone,premise,zone,overall_rating,session_usefulness,comment,support_needed", { count: "exact" })
      .order("submitted_at", { ascending: false }).range(offset, offset + PAGE_SIZE - 1),
    session.supabase.from("post_conference_responses")
      .select("id,submitted_at,full_name,email,phone,premise,zone,overall_rating,would_recommend,most_valuable,improvement_suggestion,future_topics", { count: "exact" })
      .order("submitted_at", { ascending: false }).range(offset, offset + PAGE_SIZE - 1),
  ]);
  if (during.error || post.error) return NextResponse.json({ error: "Could not load event survey reports. Check that all database migrations have been applied." }, { status: 500 });
  return NextResponse.json({
    during: { responses: during.data ?? [], total: during.count ?? 0 },
    post: { responses: post.data ?? [], total: post.count ?? 0 },
  });
}
