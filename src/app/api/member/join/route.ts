import { createHmac, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { findActivationRoster } from "@/lib/member-roster-activation";
import { normalizePhone } from "@/lib/messaging/shared";
import { POST as activate } from "@/app/api/member/activation/route";
import { sendMemberPasswordRecovery } from "@/lib/member-password-recovery";

const schema = z.object({ kind: z.enum(["email", "pcn", "phone"]), identifier: z.string().trim().min(1).max(254), email: z.email().max(254).optional(), intent: z.enum(["join", "recovery"]).default("join") });
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  if (request.headers.get("origin") !== origin) return reply({ error: "Open registration from this website." }, 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (parsed.data.kind === "email" && !z.email().safeParse(parsed.data.identifier).success)) return reply({ error: "Enter a valid email, PCN number or phone number." }, 400);
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return reply({ error: "Registration is temporarily unavailable." }, 503);
  const { kind, identifier } = parsed.data;
  try {
    const service = createSupabaseServiceClient();
    const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    for (const [value, max_attempts] of [[`join:ip:${ip}`, 30], [`join:target:${identifier.toLowerCase().replace(/\s/g, "")}`, 5], ...(parsed.data.email ? [[`join:email:${parsed.data.email.toLowerCase()}`, 5] as const] : [])] as const) {
      const { data, error } = await service.rpc("member_login_rate_limit", { target_key: createHmac("sha256", secret).update(value).digest("hex"), max_attempts, window_seconds: 900, block_seconds: 900 });
      if (error || !data?.length) throw error ?? new Error("Throttling unavailable");
      if (!data[0].allowed) return reply({ error: "Too many requests. Wait 15 minutes and try again." }, 429);
    }
    let row;
    if (kind === "phone") {
      const phone = normalizePhone(identifier);
      if (!/^[1-9]\d{6,14}$/.test(phone)) return reply({ error: "Enter a valid phone number." }, 400);
      const variants = [phone, `+${phone}`, ...(phone.startsWith("234") ? [`0${phone.slice(3)}`, phone.slice(3)] : [])];
      const { data, error } = await service.from("member_registry_2026").select("pcn_number,email,claimed_user_id").in("phone", variants).limit(2);
      if (error) throw error;
      if (data && data.length > 1) return reply({ next: parsed.data.intent === "recovery" ? "email" : "retry", message: "More than one record uses that phone number. Try your email or PCN number." });
      row = data?.[0] ?? null;
    } else row = await findActivationRoster(service, identifier);
    if (parsed.data.intent === "recovery") {
      let recoveryEmail = kind === "email" ? identifier.toLowerCase() : "";
      if (!recoveryEmail) {
        const query = service.from("member_profiles").select("account_email");
        const phone = normalizePhone(identifier);
        const { data, error } = await (kind === "phone"
          ? query.in("whatsapp_phone", [phone, `+${phone}`, ...(phone.startsWith("234") ? [`0${phone.slice(3)}`, phone.slice(3)] : [])])
          : query.eq("pcn_number", identifier.replace(/\s/g, "").toUpperCase())).limit(2);
        if (error) throw error;
        if (data && data.length > 1) return reply({ next: "email", message: "More than one record matches. Try another identifier or contact ACPN Lagos." });
        recoveryEmail = data?.[0]?.account_email || row?.email || "";
      }
      if (recoveryEmail) {
        const outcome = await sendMemberPasswordRecovery(service, await createSupabaseServerClient(), recoveryEmail, origin);
        if (outcome === "sent") return reply({ next: "sent", message: "Check the email attached to your account. Open the link in this browser to choose your password." });
      }
      if (row?.email) {
        const response = await activate(new Request(`${origin}/api/member/activation`, { method: "POST", headers: request.headers, body: JSON.stringify({ identifier: row.pcn_number }) }));
        if (!response.ok) return response;
        return reply(await response.json());
      }
      return reply({ next: "email", found: Boolean(row), message: !row && kind === "email" ? "No account was found with that email address. Try your PCN number or phone number, or register afresh." : "Try another option or register afresh." });
    }
    if (row?.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
      if (row.claimed_user_id) return reply({ next: "signin", message: "You already have an account. Sign in with your password." });
      const response = await activate(new Request(`${origin}/api/member/activation`, { method: "POST", headers: request.headers, body: JSON.stringify({ identifier: row.pcn_number }) }));
      if (!response.ok) return response;
      const result = await response.json();
      if (result.next === "signin") return reply(result);
      if (result.next !== "email") return reply({ next: "sent", message: "Check the email attached to your member record. Open the link in this browser to set your password." });
    }
    if (!parsed.data.email) return reply({ next: "email", found: Boolean(row), message: row ? "Add your email to continue. Your member record will need admin review." : "Try another identifier, or enter your email to create an account." });
    const email = parsed.data.email.trim().toLowerCase();
    // A supplied email never replaces a roster email or proves ownership of a PCN.
    // If this email itself has an imported record, use its existing activation path.
    const emailRoster = await findActivationRoster(service, email);
    if (emailRoster) {
      if (!emailRoster.email || emailRoster.claimed_user_id) return reply({ next: "signin", message: "Sign in with your password or contact ACPN Lagos for help." });
      const response = await activate(new Request(`${origin}/api/member/activation`, { method: "POST", headers: request.headers, body: JSON.stringify({ identifier: email }) }));
      if (!response.ok) return response;
      const result = await response.json();
      if (result.next === "signin" || result.next === "email") return reply(result);
      return reply({ next: "sent", message: "Check your email for a link to continue your registration." });
    }
    const { data: created, error: createError } = await service.auth.admin.createUser({ email, email_confirm: false, password: randomBytes(48).toString("base64url"), user_metadata: {
      account_type: "member",
      // Draft form values only; these do not authorize a roster claim.
      application_pcn: row?.pcn_number ?? (kind === "pcn" ? identifier.replace(/\s/g, "").toUpperCase().slice(0,40) : ""),
      application_phone: kind === "phone" ? normalizePhone(identifier) : "",
    }, app_metadata: { member_signup_pending: true } });
    if (createError && !["email_exists", "user_already_exists"].includes(createError.code ?? "")) throw createError;
    let user = created.user;
    if (!user) {
      const { data: profiles, error } = await service.from("member_profiles").select("user_id").eq("account_email", email).limit(2);
      if (error) throw error;
      if (profiles?.length === 1) {
        const result = await service.auth.admin.getUserById(profiles[0].user_id);
        if (result.error) throw result.error;
        user = result.data.user;
      }
    }
    if (!user || user.app_metadata.member_signup_pending !== true) return reply({ next: "signin", message: "If you already have an account, sign in with your password." });
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${origin}/member/activate/confirm` } });
    if (error) throw error;
    return reply({ next: "sent", message: "Check your email. Verify it, choose a password, then complete your membership and pharmacy details." });
  } catch (cause) {
    console.error("Member join failed", { code: cause && typeof cause === "object" && "code" in cause ? cause.code : "unavailable" });
    return reply({ error: "Registration is temporarily unavailable. Try again or contact ACPN Lagos." }, 503);
  }
}
