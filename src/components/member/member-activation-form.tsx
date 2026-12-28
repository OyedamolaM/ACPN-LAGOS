"use client";

import Link from "next/link";
import { useState } from "react";
import { AcpnLogo } from "@/components/acpn-logo";

type Kind = "email" | "pcn" | "phone";
const labels = { pcn: "PCN number", email: "Email address", phone: "Phone number" };

export function MemberActivationForm({ verificationFailed = false, initialIdentifier = "", initialKind, mode = "join" }: { verificationFailed?: boolean; initialIdentifier?: string; initialKind?: Kind; mode?: "join" | "recovery" }) {
  const [kind, setKind] = useState<Kind>(initialKind ?? (initialIdentifier.includes("@") ? "email" : "pcn"));
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [email, setEmail] = useState("");
  const [stage, setStage] = useState<"search" | "choice" | "email" | "sent" | "signin">("search");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(verificationFailed ? "Request a new link and open it in this browser." : "");
  function choose(next: Kind) { setKind(next); setIdentifier(""); setEmail(""); setStage("search"); setNotice(""); setError(""); }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/member/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, identifier, intent: mode, ...(stage === "email" ? { email } : {}) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not continue.");
      setNotice(result.message);
      if (result.next === "email") {
        setStage("choice");
        setNotice(result.found === false
          ? mode === "recovery" && kind === "email"
            ? "No account was found with that email address. Check it, try your PCN number or phone number, or register afresh."
            : `We couldn't find a member record with that ${labels[kind].toLowerCase()}. Try another option below, or register afresh.`
          : result.found === true ? "We found your record, but it needs an email address. Try another option or continue signup with your email." : result.message);
        if (kind === "email") setEmail(identifier);
      }
      else if (result.next === "sent" || result.next === "signin") setStage(result.next);
      else setStage("search");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not continue."); }
    finally { setBusy(false); }
  }
  const inputClass = "mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]";
  return <main className="grid min-h-screen place-items-center bg-[#f7f8f4] px-4 py-10"><section className="w-full max-w-lg rounded-3xl border border-[#e4e9e1] bg-white p-6 shadow-sm sm:p-9">
    <Link href="/" className="text-sm font-semibold text-[#126b4a]">ACPN Lagos portal</Link>
    <div className="mt-7 flex items-center gap-3"><AcpnLogo/><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">Member portal</p><h1 className="mt-1 text-2xl font-extrabold">{mode === "recovery" ? "Forgot password?" : "Register afresh"}</h1></div></div>
    {notice && <p role={stage === "choice" ? "alert" : "status"} className={`mt-5 rounded-xl p-3 text-sm leading-6 ${stage === "choice" ? "bg-[#fff5f1] text-[#9f422e]" : "bg-[#f2f7ef] text-[#31593e]"}`}>{notice}</p>}
    {stage === "choice" && <div className="mt-5 space-y-4">
      <div className="grid grid-cols-2 gap-3">{(Object.keys(labels) as Kind[]).filter(option => option !== kind).map(option => <button type="button" key={option} onClick={() => choose(option)} className="rounded-xl border border-[#dfe6df] px-3 py-3 text-sm font-semibold text-[#126b4a]">Try {labels[option].toLowerCase()}</button>)}</div>
      {mode === "recovery" ? <Link href={`/member/register?identifier=${encodeURIComponent(identifier)}&kind=${kind}`} className="block w-full rounded-full bg-[#126b4a] px-5 py-3 text-center font-bold text-white">Register afresh</Link> : <button type="button" onClick={() => { setStage("email"); setNotice(""); }} className="w-full rounded-full bg-[#126b4a] px-5 py-3 font-bold text-white">Register afresh</button>}
      <button type="button" onClick={() => { setStage("search"); setNotice(""); }} className="text-sm font-semibold text-[#126b4a] underline">Check what I entered</button>
    </div>}
    <form onSubmit={submit} className="mt-6">
      {stage === "search" && <><fieldset disabled={busy}><legend className="mb-3 text-sm font-semibold">Find your record using</legend><div className="grid grid-cols-3 gap-2">{(Object.keys(labels) as Kind[]).map(option => <button key={option} type="button" aria-pressed={kind === option} onClick={() => choose(option)} className={`rounded-xl border px-2 py-3 text-sm font-semibold ${kind === option ? "border-[#126b4a] bg-[#edf5ec] text-[#126b4a]" : "border-[#dfe6df]"}`}>{option === "pcn" ? "PCN" : option === "phone" ? "Phone" : "Email"}</button>)}</div></fieldset><label className="mt-5 block text-sm font-semibold">{labels[kind]}<input required disabled={busy} type={kind === "email" ? "email" : kind === "phone" ? "tel" : "text"} maxLength={254} autoComplete={kind === "email" ? "email" : kind === "phone" ? "tel" : "off"} value={identifier} onChange={event => setIdentifier(event.target.value)} className={inputClass}/></label></>}
      {stage === "email" && <label className="block text-sm font-semibold">Your email address<input required disabled={busy} type="email" maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className={inputClass}/></label>}
      {(stage === "search" || stage === "email") && <button disabled={busy} className="mt-5 w-full rounded-full bg-[#126b4a] px-5 py-3 font-bold text-white disabled:opacity-60">{busy ? "Please wait..." : stage === "email" ? "Verify email and continue" : "Continue"}</button>}
    </form>
    {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm leading-6 text-[#9f422e]">{error}</p>}
    {stage !== "search" && stage !== "choice" && <div className="mt-4 flex flex-wrap gap-4">{(Object.keys(labels) as Kind[]).filter(option => option !== kind).map(option => <button disabled={busy} type="button" key={option} onClick={() => choose(option)} className="text-sm font-semibold text-[#126b4a] underline">Try {labels[option].toLowerCase()}</button>)}<button disabled={busy} type="button" onClick={() => { setStage("search"); setNotice(""); }} className="text-sm font-semibold text-[#126b4a] underline">Start again</button></div>}
    <p className="mt-5 text-sm text-[#68756e]">Have an account? <Link href="/member/login" className="font-bold text-[#126b4a] underline">Sign in</Link></p>
  </section></main>;
}
