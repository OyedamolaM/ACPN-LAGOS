"use client";

import { PasswordInput } from "@/components/password-input";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useState } from "react";
import Link from "next/link";

export default function SetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    let active = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    const linkError = hash.get("error_code") ?? new URLSearchParams(window.location.search).get("error_code");
    // Invitations issued from the Supabase dashboard can use an implicit-flow
    // link. Remove its fragment before creating the PKCE browser client, then
    // store the provided session through the normal cookie-backed client.
    if (accessToken && refreshToken) window.history.replaceState(null, "", window.location.pathname + window.location.search);
    const supabase = createBrowserClient(url, key);
    void (async () => {
      if (linkError) {
        if (active) setError("This link is invalid or has expired. Request a new password reset link.");
        return;
      }
      const { data, error: sessionError } = accessToken && refreshToken
        ? await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
        : await supabase.auth.getSession();
      if (!active) return;
      if (sessionError || !data.session) setError("We couldn't verify this link. Request a new reset link and open it in the same browser and at the same address you used to request it. Links can only be used once.");
      else { setError(""); setReady(true); }
    })().catch(() => {
      if (active) setError("We couldn't verify this link. Check your connection and request a new reset link.");
    });
    return () => { active = false; };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) { setError("The passwords do not match."); return; }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) { setError("Authentication is not configured yet."); return; }
    setBusy(true); setError("");
    const supabase = createBrowserClient(url, key);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) { setError(updateError.message); setBusy(false); return; }
    await supabase.auth.signOut();
    setPassword(""); setConfirm(""); setDone(true); setBusy(false);
  }

  return <main className="grid min-h-screen place-items-center px-5 py-12"><div className="w-full max-w-md rounded-3xl border border-[#e4e9e1] bg-white p-8 shadow-sm sm:p-10"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN LAGOS · CEC 2027</p><h1 className="mt-3 text-3xl font-extrabold">Set your password</h1>{done ? <div><p className="mt-4 text-sm leading-6 text-[#68756e]">Your password is saved. You can now sign in with your email and new password.</p><Link href="/admin/login" className="mt-6 inline-block rounded-full bg-[#126b4a] px-6 py-3 font-bold text-white">Go to sign in</Link></div> : <form onSubmit={submit}><p className="mt-3 text-sm leading-6 text-[#68756e]">Choose a password for your reporting account.</p>{error&&<p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}<label className="mt-6 block text-sm font-semibold">New password<PasswordInput required minLength={8}  autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label><label className="mt-4 block text-sm font-semibold">Confirm password<PasswordInput visibilityLabel="confirmation password" required minLength={8}  autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label><button disabled={!ready||busy} className="mt-6 w-full rounded-full bg-[#126b4a] px-5 py-3.5 font-bold text-white disabled:opacity-50">{busy?"Saving…":"Save password"}</button>{!process.env.NEXT_PUBLIC_SUPABASE_URL&&<p className="mt-4 text-xs text-[#9f422e]">Authentication is not configured yet.</p>}</form>}</div></main>;
}
