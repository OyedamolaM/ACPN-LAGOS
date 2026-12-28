import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const failure = new URL("/member/reset-password?error=verification", url.origin);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(failure);
  const supabase = await createSupabaseServerClient();
  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(failure);
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user?.email_confirmed_at) throw new Error("Verify your email first.");
    const { data: required, error: requirementError } = await supabase.rpc("my_password_change_required");
    if (requirementError) throw requirementError;
    return NextResponse.redirect(new URL(required ? "/member/change-password?next=%2Fmember%2Fprofile" : "/member/reset-password/new", url.origin));
  } catch {
    await supabase.auth.signOut();
    return NextResponse.redirect(failure);
  }
}
