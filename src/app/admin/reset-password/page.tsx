"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { isAuthApiError } from "@supabase/supabase-js";
import Link from "next/link";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) { setError("Authentication is not configured yet."); return; }
    setBusy(true); setError("");
    try {
      const supabase = createBrowserClient(url, key);
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/admin/set-password`,
      });
      if (resetError) throw resetError;
      setSent(true);
    } catch (cause) {
      if (isAuthApiError(cause)) {
        if (cause.status === 429) setError("Too many email requests. Wait a while, then try again.");
        else if (cause.status === 401 || cause.status === 403) setError("Supabase rejected the request. Check the project URL and public anon key in .env.local, then restart the app.");
        else setError(`Supabase could not send the reset request (status ${cause.status ?? "unknown"}). Check Authentication logs in your Supabase dashboard.`);
      } else {
        setError("The app could not reach Supabase. Check your network and browser console, then try again.");
      }
    } finally { setBusy(false); }
  }

  return <main className="grid min-h-screen place-items-center px-5 py-12"><div className="w-full max-w-md rounded-3xl border border-[#e4e9e1] bg-white p-8 shadow-sm sm:p-10"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN LAGOS · CEC 2027</p><h1 className="mt-3 text-3xl font-extrabold">Reset your password</h1>{sent ? <p role="status" className="mt-4 text-sm leading-6 text-[#68756e]">If an account exists for that email, a reset link will be sent. Check your inbox and spam folder, then open the link in this same browser.</p> : <form onSubmit={submit}><p className="mt-3 text-sm leading-6 text-[#68756e]">Enter the email address used for your reporting account.</p><label className="mt-6 block text-sm font-semibold">Email<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label>{error&&<p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}<button disabled={busy} className="mt-6 w-full rounded-full bg-[#126b4a] px-5 py-3.5 font-bold text-white disabled:opacity-50">{busy?"Sending…":"Send reset link"}</button></form>}<Link href="/admin/login" className="mt-6 inline-block text-sm font-semibold text-[#126b4a]">Back to sign in</Link></div></main>;
}
