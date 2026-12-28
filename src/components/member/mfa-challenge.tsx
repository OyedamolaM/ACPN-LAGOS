"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { recoveryCodesEnabled } from "@/lib/supabase/features";

export function MfaChallenge() {
  const router = useRouter();
  const search = useSearchParams();
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const next = search.get("next")?.startsWith("/") && !search.get("next")?.startsWith("//") ? search.get("next")! : "/member";

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const supabase = createSupabaseBrowserClient();
      if (recoveryCodesEnabled && recovery) {
        const { error: verifyError } = await supabase.auth.mfa.recoveryCodes.verify({ code });
        if (verifyError) throw verifyError;
      } else {
        const { data, error: listError } = await supabase.auth.mfa.listFactors();
        if (listError) throw listError;
        const factor = data.totp.find(item => item.status === "verified");
        if (!factor) throw new Error("No verified authenticator app is set up. Contact an administrator for help.");
        const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.replace(/\s/g, "") });
        if (verifyError) throw verifyError;
      }
      router.replace(next); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "That code could not be verified."); }
    finally { setBusy(false); }
  }

  return <main className="grid min-h-screen place-items-center bg-[#f7f8f4] px-4 py-10"><section className="w-full max-w-md rounded-3xl border border-[#e4e9e1] bg-white p-7 shadow-sm sm:p-9"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">Account security</p><h1 className="mt-2 text-2xl font-extrabold">Verify it’s you</h1><p className="mt-2 text-sm leading-6 text-[#68756e]">Enter the current code from your authenticator app{recovery ? " or a saved one-time recovery code" : ""} to continue.</p><form onSubmit={verify} className="mt-6"><label className="block text-sm font-semibold">{recovery ? "Recovery code" : "Authenticator code"}<input required autoComplete="one-time-code" inputMode={recovery ? "text" : "numeric"} value={code} onChange={event => setCode(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label>{error&&<p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}<button disabled={busy} className="mt-5 w-full rounded-full bg-[#126b4a] px-5 py-3 font-bold text-white disabled:opacity-60">{busy?"Checking…":"Continue"}</button></form>{recoveryCodesEnabled&&<button type="button" onClick={()=>{setRecovery(!recovery);setCode("");setError("");}} className="mt-4 text-sm font-semibold text-[#126b4a] underline">{recovery?"Use authenticator app":"Use a recovery code"}</button>}</section></main>;
}
