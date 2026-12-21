"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { AcpnLogo } from "@/components/acpn-logo";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type RosterMember = { pcn_number: string; full_name: string; email: string; phone: string; zone: string; premise_name: string; dues_2026_paid: boolean };

export function MemberAuthForm({ mode, returnTo = "/member" }: { mode: "register" | "login"; returnTo?: string }) {
  const router = useRouter();
  const registering = mode === "register";
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [pcn, setPcn] = useState("");
  const [rosterMember, setRosterMember] = useState<RosterMember | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => { setConfirmed(new URLSearchParams(window.location.search).has("confirmed")); }, []);

  async function findRosterMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLookupBusy(true); setError(""); setNotice(""); setRosterMember(null);
    try {
      const response = await fetch("/api/member/roster-lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pcn }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not find that member record.");
      setRosterMember(result.member); if (result.member.email) setEmail(result.member.email);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Member lookup is temporarily unavailable."); }
    finally { setLookupBusy(false); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const supabase = createSupabaseBrowserClient();
      if (registering) {
        if (!rosterMember) throw new Error("Find your member record by PCN first.");
        if (password !== confirm) throw new Error("The passwords do not match.");
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(), password,
          options: { emailRedirectTo: `${window.location.origin}/member/login?confirmed=1`, data: { account_type: "member", pcn_number: rosterMember.pcn_number } },
        });
        if (authError) throw authError;
        if (data.session) {
          const { error: claimError } = await supabase.rpc("claim_my_roster_account");
          if (claimError) throw claimError;
          router.replace("/member"); router.refresh();
        } else setNotice("Check your email and tap the confirmation link. Your 2026 ACPN Lagos member record will then be connected to your account.");
      } else {
        const response = await fetch("/api/member/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier, password }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "We couldn't sign you in.");
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.user_metadata?.pcn_number) {
          const { error: claimError } = await supabase.rpc("claim_my_roster_account");
          if (claimError) throw claimError;
        }
        const { data: passwordChangeRequired } = await supabase.rpc("my_password_change_required");
        if (passwordChangeRequired) {
          router.replace(`/member/change-password?next=${encodeURIComponent(returnTo)}`); router.refresh(); return;
        }
        const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        const { data: factors } = await supabase.auth.mfa.listFactors();
        if (!factors?.totp.some((factor) => factor.status === "verified")) {
          router.replace(`/member/security?setup=1&next=${encodeURIComponent(returnTo)}`); router.refresh(); return;
        }
        if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
          router.replace(`/member/mfa?next=${encodeURIComponent(returnTo)}`); router.refresh(); return;
        }
        router.replace(returnTo); router.refresh();
      }
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "";
      setError(detail && (detail.includes("PCN") || detail.includes("member record") || detail.includes("claimed") || detail.includes("email") || detail.includes("passwords do not match") || detail.includes("sign you in") || detail.includes("Sign in")) ? detail : registering ? "We couldn't create the account. Check the email and password, or contact ACPN Lagos if this email is already registered." : "We couldn't sign you in. Check your details and password and try again.");
    } finally { setBusy(false); }
  }

  return <main className="grid min-h-screen place-items-center bg-[#f7f8f4] px-4 py-10"><div className="w-full max-w-lg rounded-[28px] border border-[#e4e9e1] bg-white p-6 shadow-[0_12px_40px_rgba(24,37,31,.06)] sm:p-9">
    <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#126b4a]"><ArrowLeft size={16}/> ACPN Lagos portal</Link>
    <div className="mt-7 flex items-center gap-3"><AcpnLogo/><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">Member portal</p><h1 className="mt-1 text-2xl font-extrabold">{registering ? "Claim your member account" : "Member sign in"}</h1></div></div>
    <p className="mt-5 text-sm leading-6 text-[#68756e]">{registering ? "Enter your PCN number to find the record created from the ACPN Lagos 2026 paid-dues list." : "Sign in using your email address, PCN number, or phone number and password."}</p>
    {mode === "login" && confirmed && <p role="status" className="mt-4 rounded-xl bg-[#f2f7ef] p-3 text-sm text-[#31593e]">Email confirmed. Sign in to finish connecting your member record.</p>}
    {registering && <form onSubmit={findRosterMember} className="mt-6"><label className="block text-sm font-semibold">PCN registration number<input required autoComplete="off" maxLength={40} value={pcn} onChange={event => { setPcn(event.target.value); setRosterMember(null); }} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]"/></label><button disabled={lookupBusy} className="mt-3 w-full rounded-full border border-[#dfe6df] px-5 py-3 font-bold text-[#126b4a] disabled:opacity-60">{lookupBusy ? "Looking up your record…" : "Find my member record"}</button></form>}
    {rosterMember && <section className="mt-4 rounded-2xl border border-[#dce8d8] bg-[#f2f7ef] p-4"><p className="text-xs font-bold uppercase tracking-wide text-[#126b4a]">Member record found</p><p className="mt-1 text-lg font-extrabold">{rosterMember.full_name}</p><p className="mt-1 text-xs leading-5 text-[#526653]">PCN {rosterMember.pcn_number}{rosterMember.zone ? ` · ${rosterMember.zone} Zone` : ""}{rosterMember.premise_name ? ` · ${rosterMember.premise_name}` : ""}</p><p className="mt-2 text-xs text-[#526653]">2026 ACPN Lagos paid-dues record: {rosterMember.dues_2026_paid ? "found" : "not recorded"}</p></section>}
    <form onSubmit={submit} className="mt-6">
      {(!registering || rosterMember) && <><label className="block text-sm font-semibold">{registering ? "Email address" : "Email, PCN number, or phone number"}<input required type={registering ? "email" : "text"} autoComplete={registering ? "email" : "username"} maxLength={254} readOnly={Boolean(registering && rosterMember?.email)} value={registering ? email : identifier} onChange={event => registering ? setEmail(event.target.value) : setIdentifier(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5] read-only:bg-[#f7f8f4]"/></label>{registering && rosterMember?.email && <p className="mt-1 text-xs text-[#68756e]">Use the email address on your member record to claim it.</p>}
      <label className="mt-4 block text-sm font-semibold">{registering ? "Create a password" : "Password"}<input required minLength={8} type="password" autoComplete={registering ? "new-password" : "current-password"} value={password} onChange={event => setPassword(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]"/></label>
      {registering && <label className="mt-4 block text-sm font-semibold">Confirm password<input required minLength={8} type="password" autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]"/></label>}
      {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}{notice && <p role="status" className="mt-4 rounded-xl bg-[#f2f7ef] p-3 text-sm leading-6 text-[#31593e]">{notice}</p>}
      <button disabled={busy} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#126b4a] px-5 py-3.5 font-bold text-white transition hover:bg-[#0b4933] disabled:opacity-60"><LockKeyhole size={17}/>{busy ? "Please wait…" : registering ? "Claim my member account" : "Sign in"}</button></>}
    </form>
    {error && registering && !rosterMember && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}
    <p className="mt-5 text-center text-sm text-[#68756e]">{registering ? "Already have an account?" : "Need an account?"} <Link href={registering ? "/member/login" : "/member/register"} className="font-bold text-[#126b4a] hover:underline">{registering ? "Sign in" : "Claim your account"}</Link></p>
  </div></main>;
}
