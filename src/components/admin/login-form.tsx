"use client";

import { PasswordInput } from "@/components/password-input";

import { getAdminLoginDestination } from "@/lib/admin-login";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { LockKeyhole } from "lucide-react";
import Link from "next/link";

export function AdminLoginForm({ authenticatorRequired, initialError = "" }: { authenticatorRequired: boolean; initialError?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  async function login(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    let supabase;
    try { supabase = createSupabaseBrowserClient(); }
    catch { setError("Admin sign-in is not configured yet."); setBusy(false); return; }
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) { setError("We couldn't sign you in. Check your details and try again."); return; }
      const destination = await getAdminLoginDestination(supabase, authenticatorRequired);
      // Complete a document navigation after sign-in so the server receives
      // the updated cookies and no prefetched login response is reused.
      window.location.assign(destination);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not finish sign-in. Please retry.");
    } finally { setBusy(false); }
  }

  return <main className="grid min-h-screen place-items-center px-5 py-12"><form onSubmit={login} className="w-full max-w-md rounded-3xl border border-[#e4e9e1] bg-white p-8 shadow-sm sm:p-10"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#e9f1de] text-[#126b4a]"><LockKeyhole size={22}/></span><p className="mt-7 text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN LAGOS · CEC 2027</p><h1 className="mt-2 text-3xl font-extrabold">Admin sign in</h1><p className="mt-2 text-sm text-[#68756e]">Sign in with your conference reporting account.</p><label className="mt-7 block text-sm font-semibold">Email<input required type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label><label className="mt-4 block text-sm font-semibold">Password<PasswordInput required  autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label><Link href="/admin/reset-password" className="mt-3 inline-block text-sm font-semibold text-[#126b4a]">Forgot or need to set your password?</Link>{error&&<p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}<button disabled={busy} className="mt-6 w-full rounded-full bg-[#126b4a] px-5 py-3.5 font-bold text-white hover:bg-[#0b4933] disabled:opacity-60">{busy?"Signing in…":"Sign in"}</button><p className="mt-5 text-center text-xs text-[#849087]">Reporting accounts are managed in Supabase.</p></form></main>;
}
