"use client";

import { PasswordInput } from "@/components/password-input";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { AcpnLogo } from "@/components/acpn-logo";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { isMemberProfileComplete } from "@/lib/member-profile-completion";

export function MemberAuthForm({ returnTo = "/member", authenticatorRequired = true }: { mode: "login"; returnTo?: string; authenticatorRequired?: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<"pcn" | "email" | "phone">("pcn");
  const labels = { pcn: "PCN number", email: "Email address", phone: "Phone number" };
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failureReason, setFailureReason] = useState<"not_found" | "unfinished" | "incorrect" | null>(null);
  const [unmatchedKinds, setUnmatchedKinds] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => { queueMicrotask(() => setConfirmed(new URLSearchParams(window.location.search).has("confirmed"))); }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setFailureReason(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const response = await fetch("/api/member/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, identifier, password }) });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "We couldn't sign you in. Check your details and try again.");
        if (result.reason === "not_found" || result.reason === "unfinished" || result.reason === "incorrect") setFailureReason(result.reason);
        if (result.reason === "not_found") setUnmatchedKinds(current => current.includes(kind) ? current : [...current, kind]);
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.user_metadata?.pcn_number) {
        const { error: claimError } = await supabase.rpc("claim_my_roster_account");
        if (claimError) throw claimError;
      }
      const { data: passwordChangeRequired } = await supabase.rpc("my_password_change_required");
      if (passwordChangeRequired) {
        router.replace(`/member/change-password?next=${encodeURIComponent(returnTo)}`); router.refresh(); return;
      }
      if (authenticatorRequired) {
        const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        const { data: factors } = await supabase.auth.mfa.listFactors();
        if (!factors?.totp.some((factor) => factor.status === "verified")) {
          router.replace(`/member/security?setup=1&next=${encodeURIComponent(returnTo)}`); router.refresh(); return;
        }
        if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
          router.replace(`/member/mfa?next=${encodeURIComponent(returnTo)}`); router.refresh(); return;
        }
      }
      const { data: profile } = user ? await supabase.from("member_profiles").select("*").eq("user_id", user.id).maybeSingle() : { data: null };
      router.replace(returnTo === "/member" && profile && !isMemberProfileComplete(profile) ? "/member/profile" : returnTo); router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't sign you in. Check your details and try again.");
    } finally { setBusy(false); }
  }

  return <main className="grid min-h-screen place-items-center bg-[#f7f8f4] px-4 py-10"><div className="w-full max-w-lg rounded-[28px] border border-[#e4e9e1] bg-white p-6 shadow-sm sm:p-9">
    <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#126b4a]"><ArrowLeft size={16}/> ACPN Lagos portal</Link>
    <div className="mt-7 flex items-center gap-3"><AcpnLogo/><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">Member portal</p><h1 className="mt-1 text-2xl font-extrabold">Member sign in</h1></div></div>
    {confirmed && <p role="status" className="mt-4 rounded-xl bg-[#f2f7ef] p-3 text-sm text-[#31593e]">Email confirmed. Sign in to finish connecting your member record.</p>}
    <form onSubmit={submit} className="mt-6">
      <fieldset disabled={busy}><legend className="mb-3 text-sm font-semibold">Sign in using</legend><div className="grid grid-cols-3 gap-2">{(["pcn", "email", "phone"] as const).map(option => <button type="button" key={option} aria-pressed={kind === option} onClick={() => { setKind(option); setIdentifier(""); setError(""); setFailureReason(null); }} className={`rounded-xl border px-2 py-3 text-sm font-semibold ${kind === option ? "border-[#126b4a] bg-[#edf5ec] text-[#126b4a]" : "border-[#dfe6df]"}`}>{option === "pcn" ? "PCN" : option === "email" ? "Email" : "Phone"}</button>)}</div></fieldset>
      <label className="mt-5 block text-sm font-semibold">{labels[kind]}<input required type={kind === "email" ? "email" : kind === "phone" ? "tel" : "text"} autoComplete="username" maxLength={254} value={identifier} onChange={event => setIdentifier(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label>
      <label className="mt-4 block text-sm font-semibold">Password<PasswordInput required minLength={8} maxLength={256} autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label>
      <Link href={`/member/reset-password?identifier=${encodeURIComponent(identifier)}&kind=${kind}`} className="mt-3 inline-block text-sm font-semibold text-[#126b4a] underline">Forgot password?</Link>
      {error && <div className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">
        <p role="alert">{error}</p>
        {failureReason && <div className="mt-3 flex flex-wrap gap-4">{(["pcn", "email", "phone"] as const).filter(option => option !== kind).map(option => <button type="button" key={option} onClick={() => { setKind(option); setIdentifier(""); setError(""); setFailureReason(null); }} className="font-semibold underline">Try {labels[option].toLowerCase()}</button>)}</div>}
        {failureReason === "unfinished" && <Link href={`/member/reset-password?identifier=${encodeURIComponent(identifier)}&kind=${kind}`} className="mt-3 inline-block font-semibold underline">Complete your registration</Link>}
        {failureReason === "not_found" && unmatchedKinds.length === 3 && <p className="mt-3">Still no match? <Link href="/member/register" className="font-semibold underline">Register afresh</Link>.</p>}
      </div>}
      <button disabled={busy} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#126b4a] px-5 py-3.5 font-bold text-white disabled:opacity-60"><LockKeyhole size={17}/>{busy ? "Please wait..." : "Sign in"}</button>
    </form>
    <p className="mt-5 text-center text-sm"><Link href="/member/register" className="font-semibold text-[#126b4a] underline">Register afresh</Link></p>
  </div></main>;
}
