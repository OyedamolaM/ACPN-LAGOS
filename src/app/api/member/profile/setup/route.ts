import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Open membership setup from this website." }, { status: 403 });
  }
  const session = await getMemberSession();
  if (!session) return NextResponse.json({ error: "Sign in before setting up membership." }, { status: 401 });
  if (!session.user.email_confirmed_at || !session.user.email) {
    return NextResponse.json({ error: "Confirm your account email before setting up membership." }, { status: 403 });
  }
  try {
    // Use only the authenticated user's identity. Existing profiles, review
    // decisions and admin roles are never overwritten by membership setup.
    const { error } = await createSupabaseServiceClient().from("member_profiles").upsert({
      user_id: session.user.id,
      account_email: session.user.email.toLowerCase(),
      profile_status: "incomplete",
    }, { onConflict: "user_id", ignoreDuplicates: true });
    if (error) {
      console.error("Membership setup failed", { code: error.code });
      return NextResponse.json({ error: "Could not create your membership profile. Ask the administrator to check the member profile migrations." }, { status: 503 });
    }
    return NextResponse.json({ next: "/member/profile" });
  } catch {
    return NextResponse.json({ error: "Membership setup is temporarily unavailable. Check the server configuration and try again." }, { status: 503 });
  }
}
