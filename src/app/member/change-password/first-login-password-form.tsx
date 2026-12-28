"use client";

import { PasswordInput } from "@/components/password-input";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function FirstLoginPasswordForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nextValue = search.get("next");
  const next = nextValue?.startsWith("/") && !nextValue.startsWith("//") ? nextValue : "/member";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/account/first-login-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password, confirm }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save the new password.");
      router.replace(next); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the new password."); }
    finally { setBusy(false); }
  }

  return <main className="grid min-h-screen place-items-center bg-[#f7f8f4] px-4 py-10"><section className="w-full max-w-md rounded-3xl border border-[#e4e9e1] bg-white p-7 shadow-sm sm:p-9"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">First sign-in</p><h1 className="mt-2 text-2xl font-extrabold">Choose your password</h1><p className="mt-2 text-sm leading-6 text-[#68756e]">For your security, set a password you’ll use from now on. Use at least 8 characters and choose one that is hard for others to guess.</p><form onSubmit={submit} className="mt-6"><label className="block text-sm font-semibold">New password<PasswordInput required minLength={8} maxLength={256}  autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label><label className="mt-4 block text-sm font-semibold">Confirm new password<PasswordInput visibilityLabel="confirmation password" required minLength={8} maxLength={256}  autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label>{error && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}<button disabled={busy} className="mt-6 w-full rounded-full bg-[#126b4a] px-5 py-3.5 font-bold text-white disabled:opacity-60">{busy ? "Saving…" : "Save password"}</button></form></section></main>;
}
