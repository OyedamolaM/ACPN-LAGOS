import { createHmac } from "node:crypto";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

const loginSchema = z.object({ identifier: z.string().trim().min(1).max(254), password: z.string().min(1).max(256) });

export async function POST(request: Request) {
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter your email, PCN number or phone number, and password." }, { status: 400 });

  const { identifier, password } = parsed.data;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return NextResponse.json({ error: "Sign in is temporarily unavailable. Please try again." }, { status: 503 });
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const requestIp = request.headers.get("x-real-ip")?.trim() || forwardedFor || "ip-unavailable";
  const rateKey = createHmac("sha256", serviceKey).update(`${requestIp}\n${identifier.toLowerCase()}`).digest("hex");
  try {
    const { data: limit, error: limitError } = await createSupabaseServiceClient()
      .rpc("member_login_rate_limit", { target_key: rateKey, max_attempts: 8, window_seconds: 900, block_seconds: 900 });
    if (limitError || !limit?.length) throw limitError ?? new Error("LOGIN_RATE_LIMIT_UNAVAILABLE");
    if (!limit[0].allowed) return NextResponse.json(
      { error: "Too many sign-in attempts. Wait 15 minutes before trying again." },
      { status: 429, headers: { "Retry-After": String(limit[0].retry_after_seconds), "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Sign in is temporarily unavailable. Please try again." }, { status: 503 });
  }

  let email = identifier.toLowerCase();
  if (!email.includes("@")) {
    try {
      const { data, error } = await createSupabaseServiceClient().rpc("member_login_email_for_identifier", { identifier });
      if (error) throw error;
      if (typeof data !== "string" || !data) return NextResponse.json({ error: "We couldn't sign you in. Check your details or contact ACPN Lagos." }, { status: 401 });
      email = data;
    } catch {
      return NextResponse.json({ error: "Sign in is temporarily unavailable. Please try again." }, { status: 503 });
    }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.json({ error: "Sign in is temporarily unavailable. Please try again." }, { status: 503 });
  const cookieStore = await cookies();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
    },
  });
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return NextResponse.json({ error: "We couldn't sign you in. Check your details or contact ACPN Lagos." }, { status: 401 });
  await createSupabaseServiceClient().rpc("member_login_rate_limit", {
    target_key: rateKey, max_attempts: 8, window_seconds: 900, block_seconds: 900, clear_after_success: true,
  });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
