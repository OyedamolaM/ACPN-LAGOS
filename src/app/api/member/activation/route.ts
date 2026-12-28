import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { activationNotice, findActivationRoster, provisionRosterAccount } from "@/lib/member-roster-activation";

const schema = z.object({ identifier: z.string().trim().min(1).max(254) });

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  if (request.headers.get("origin") !== origin) return NextResponse.json({ error: "Continue your registration from this website." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter your email address or PCN number." }, { status: 400 });
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return NextResponse.json({ error: "Registration is temporarily unavailable." }, { status: 503 });
  try {
    const service = createSupabaseServiceClient();
    const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    // Limit both the source IP and target, so varying identifiers cannot flood mail.
    for (const [value, max_attempts] of [[`activation:ip:${ip}`, 30], [`activation:target:${parsed.data.identifier.toLowerCase().replace(/\s/g, "")}`, 5]] as const) {
      const target_key = createHmac("sha256", secret).update(value).digest("hex");
      const { data, error } = await service.rpc("member_login_rate_limit", { target_key, max_attempts, window_seconds: 900, block_seconds: 900 });
      if (error || !data?.length) throw error ?? new Error("Activation throttling unavailable.");
      if (!data[0].allowed) return NextResponse.json({ error: "Too many requests. Wait 15 minutes and try again." }, { status: 429 });
    }
    const row = await findActivationRoster(service, parsed.data.identifier);
    if (row && !row.claimed_user_id) {
      // Also supports rosters imported before account provisioning was added.
      const outcome = await provisionRosterAccount(service, row);
      if (outcome === "needsEmail") return NextResponse.json({ next: "email", message: "This record needs email review. Add your own email to start an application." }, { headers: { "Cache-Control": "private, no-store" } });
      {
        const { data: profiles, error: profileError } = await service.from("member_profiles")
          .select("user_id").eq("account_email", row.email.toLowerCase()).limit(2);
        if (profileError) throw profileError;
        if (profiles?.length === 1) {
          const { data: { user }, error: userError } = await service.auth.admin.getUserById(profiles[0].user_id);
          if (userError) throw userError;
          if (user?.app_metadata.roster_activation_pending === true && user.app_metadata.imported_roster_pcn === row.pcn_number) {
            const supabase = await createSupabaseServerClient();
            const { error } = await supabase.auth.signInWithOtp({ email: row.email.toLowerCase(), options: {
              shouldCreateUser: false, emailRedirectTo: `${origin}/member/activate/confirm`,
            } });
            if (error) throw error;
            return NextResponse.json({ next: "sent", message: activationNotice }, { headers: { "Cache-Control": "private, no-store" } });
          }
        }
      }
    }
    return NextResponse.json({ next: "signin", message: "If you already have an account, sign in with your password. Otherwise try another identifier or contact ACPN Lagos." }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    console.error("Member activation request failed", { code: typeof cause === "object" && cause !== null && "code" in cause ? cause.code : "unavailable" });
    return NextResponse.json({ error: "Registration is temporarily unavailable. Try again or contact ACPN Lagos." }, { status: 503 });
  }
}
