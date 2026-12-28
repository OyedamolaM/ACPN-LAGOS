"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PasswordInput } from "@/components/password-input";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function MemberNewPasswordPage() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let active = true;
    void (async () => {
      const { data: { user }, error } = await createSupabaseBrowserClient().auth.getUser();
      if (!active) return;
      if (error || !user?.email_confirmed_at) setError("Open a valid reset link from your email first.");
      else setReady(true);
    })().catch(() => { if (active) setError("Could not verify your session. Request a new reset link."); });
    return () => { active = false; };
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await supabase.auth.signOut();
      setPassword(""); setConfirm(""); setDone(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save your password. Try again or request a new link."); }
    finally { setBusy(false); }
  }
  return <main className="grid min-h-screen place-items-center bg-[#f7f8f4] px-4 py-10"><section className="w-full max-w-md rounded-3xl border border-[#e4e9e1] bg-white p-7 sm:p-9">
    <h1 className="text-2xl font-extrabold">Choose a new password</h1>
    {done ? <><p role="status" className="mt-4 text-sm text-[#31593e]">Password saved. Sign in with your new password.</p><Link href="/member/login" className="mt-5 inline-block font-bold text-[#126b4a] underline">Sign in</Link></> : <form onSubmit={submit} className="mt-5">
      <label className="block text-sm font-semibold">New password<PasswordInput required minLength={8} maxLength={256} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3"/></label>
      <label className="mt-4 block text-sm font-semibold">Confirm password<PasswordInput required minLength={8} maxLength={256} visibilityLabel="confirmation password" autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3"/></label>
      {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}
      <button disabled={!ready || busy} className="mt-5 w-full rounded-full bg-[#126b4a] px-5 py-3 font-bold text-white disabled:opacity-60">{busy ? "Saving..." : "Save password"}</button>
      <Link href="/member/reset-password" className="mt-4 inline-block text-sm font-semibold text-[#126b4a] underline">Request a new link</Link>
    </form>}
  </section></main>;
}
