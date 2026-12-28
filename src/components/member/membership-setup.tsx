"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function MembershipSetup() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function setup() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/member/profile/setup", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not start membership setup.");
      router.replace("/member/profile"); router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start membership setup.");
      setBusy(false);
    }
  }
  return <section className="mt-8 rounded-3xl border border-[#e4e9e1] bg-white p-6">
    <h2 className="font-bold">Set up your membership</h2>
    <p className="mt-2 text-sm leading-6 text-[#68756e]">Use your existing account to complete your PCN, contact and pharmacy details, then submit your membership profile for review. You do not need a second account.</p>
    <button type="button" disabled={busy} onClick={setup} className="mt-4 rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? "Starting…" : "Set up my membership"}</button>
    {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}
  </section>;
}
