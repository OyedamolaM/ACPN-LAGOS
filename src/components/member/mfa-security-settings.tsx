"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { recoveryCodesEnabled } from "@/lib/supabase/features";

type Factor = { id: string; status: string; friendly_name?: string | null };
function recoveryEnrollmentDisabled(cause: unknown) {
  return typeof cause === "object" && cause !== null && "code" in cause
    && cause.code === "mfa_recovery_codes_enroll_not_enabled";
}

export function MfaSecuritySettings() {
  const router = useRouter();
  const search = useSearchParams();
  const [factor, setFactor] = useState<Factor | null>(null);
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [pendingId, setPendingId] = useState("");
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [recoveryUnavailable, setRecoveryUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const next = search.get("next")?.startsWith("/") && !search.get("next")?.startsWith("//") ? search.get("next")! : "/member";

  async function refresh() {
    const supabase = createSupabaseBrowserClient();
    const { data, error: factorError } = await supabase.auth.mfa.listFactors();
    if (factorError) throw factorError;
    const verified = data.totp.find(item => item.status === "verified");
    setFactor(verified ?? null);
    if (!recoveryCodesEnabled) { setRemaining(null); return; }
    try { const { data: status } = await supabase.auth.mfa.recoveryCodes.getStatus(); setRemaining(status?.remaining ?? null); }
    catch { setRemaining(null); }
  }
  useEffect(() => { Promise.resolve().then(refresh).catch(cause => setError(cause instanceof Error ? cause.message : "Could not load security settings.")); }, []);

  async function enroll() {
    setBusy(true); setError(""); setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      const friendlyName = "ACPN member authenticator";
      const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) throw factorsError;
      const verified = factors.totp.find(item => item.status === "verified");
      if (verified) {
        setFactor(verified);
        return;
      }
      // A reload or failed QR render can leave an unfinished enrollment behind.
      for (const stale of factors.all.filter(item => item.factor_type === "totp" && item.status === "unverified" && item.friendly_name === friendlyName)) {
        const { error: cleanupError } = await supabase.auth.mfa.unenroll({ factorId: stale.id });
        if (cleanupError) throw cleanupError;
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName });
      if (enrollError) throw enrollError;
      const svgPrefix = "data:image/svg+xml;utf-8,";
      const qrCode = data.totp.qr_code;
      const safeQr = qrCode.startsWith(svgPrefix)
        ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrCode.slice(svgPrefix.length))}`
        : qrCode.trimEnd();
      setPendingId(data.id); setQr(safeQr); setSecret(data.totp.secret);
      setMessage("Scan this QR code with an authenticator app, then enter the 6-digit code to confirm setup.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not start authenticator setup."); }
    finally { setBusy(false); }
  }

  async function verifyEnrollment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const { error: verifyError } = await createSupabaseBrowserClient().auth.mfa.challengeAndVerify({ factorId: pendingId, code: code.replace(/\s/g, "") });
      if (verifyError) throw verifyError;
      setQr(""); setSecret(""); setPendingId(""); setCode("");
      await refresh();
      if (!recoveryCodesEnabled) {
        setMessage("Authenticator enabled. You can now continue.");
        return;
      }
      try {
        const { data, error: generateError } = await createSupabaseBrowserClient().auth.mfa.recoveryCodes.generate({ friendlyName: "ACPN backup codes" });
        if (generateError) throw generateError;
        setCodes(data.codes); setMessage("Authenticator enabled. Save these recovery codes now; they are shown only once.");
      } catch (cause) {
        if (recoveryEnrollmentDisabled(cause)) {
          setRecoveryUnavailable(true);
          setMessage("Authenticator enabled. Recovery codes are currently unavailable. You can continue and sign in using your authenticator app.");
        } else {
          setMessage("Authenticator enabled. Recovery codes could not be created. You can retry or continue using your authenticator app.");
          setError(cause instanceof Error ? cause.message : "Recovery codes are unavailable.");
        }
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not verify the authenticator code."); }
    finally { setBusy(false); }
  }

  async function makeCodes() {
    if (!recoveryCodesEnabled) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      const { data: status } = await supabase.auth.mfa.recoveryCodes.getStatus();
      const result = status ? await supabase.auth.mfa.recoveryCodes.regenerate() : await supabase.auth.mfa.recoveryCodes.generate({ friendlyName: "ACPN backup codes" });
      if (result.error) throw result.error;
      setCodes(result.data.codes); setMessage("Store these codes somewhere safe. Each code works once and cannot be viewed again."); await refresh();
    } catch (cause) {
      if (recoveryEnrollmentDisabled(cause)) {
        setRecoveryUnavailable(true);
        setMessage("Recovery codes are currently unavailable. You can continue and sign in using your authenticator app.");
      } else {
        setError(cause instanceof Error ? cause.message : "Could not create recovery codes.");
      }
    }
    finally { setBusy(false); }
  }

  return <section className="rounded-3xl border border-[#e4e9e1] bg-white p-6 sm:p-8"><h2 className="text-xl font-extrabold">Two-factor authentication</h2><p className="mt-2 text-sm leading-6 text-[#68756e]">Use an authenticator app when signing in. {recoveryCodesEnabled && "Recovery codes let you get back in if you lose that device."}</p>
    <div className="mt-5 rounded-2xl bg-[#f7f8f4] p-4 text-sm">Authenticator: <strong>{factor ? "Enabled" : pendingId ? "Setup in progress" : "Not enabled"}</strong>{remaining!==null&&<span className="ml-2 text-[#68756e]">· {remaining} recovery codes remaining</span>}</div>
    {!factor&&!pendingId&&<button type="button" disabled={busy} onClick={enroll} className="mt-4 rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-60">Set up authenticator app</button>}
    {pendingId&&<form onSubmit={verifyEnrollment} className="mt-5"><p className="text-sm font-semibold">Scan this QR code</p>{qr&&<Image src={qr} alt="Authenticator setup QR code" width={220} height={220} unoptimized className="mt-3 rounded-xl border border-[#e4e9e1]"/>}<p className="mt-3 break-all text-xs text-[#68756e]">Manual key: {secret}</p><label className="mt-4 block text-sm font-semibold">6-digit code<input required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event=>setCode(event.target.value)} className="mt-2 block w-full max-w-xs rounded-xl border border-[#dfe6df] px-4 py-3 font-normal"/></label><button disabled={busy} className="mt-4 rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{busy?"Verifying…":"Verify and enable"}</button></form>}
    {factor&&recoveryCodesEnabled&&!recoveryUnavailable&&<button type="button" disabled={busy} onClick={makeCodes} className="mt-4 rounded-full border border-[#dfe6df] px-5 py-3 text-sm font-bold text-[#126b4a] disabled:opacity-60">{busy?"Working…":remaining===null?"Generate recovery codes":"Replace recovery codes"}</button>}
    {codes.length>0&&<div className="mt-5 rounded-2xl border border-[#c9ddc7] bg-[#f2f7ef] p-4"><p className="text-sm font-bold">Save these codes now</p><div className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm">{codes.map(item=><code key={item} className="rounded bg-white p-2">{item}</code>)}</div><button type="button" onClick={()=>{setCodes([]);if(search.get("next")) { router.replace(next); router.refresh(); }}} className="mt-3 text-xs font-bold text-[#126b4a] underline">I saved my codes</button></div>}
    {factor&&codes.length===0&&<div className="mt-5"><button type="button" disabled={busy} onClick={()=>{router.replace(next);router.refresh();}} className="rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-60">Continue</button></div>}
    {message&&<p role="status" className="mt-4 rounded-xl bg-[#f2f7ef] p-3 text-sm text-[#31593e]">{message}</p>}{error&&<p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}
  </section>;
}
