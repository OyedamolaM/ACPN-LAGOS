"use client";
import { FormEvent, useRef, useState } from "react";

export function ZoneAccountForm({ zone, owner }: { zone?: string; owner?: "national" | "lagos" | "building" }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [banks, setBanks] = useState<{ name: string; code: string }[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function open() {
    dialog.current?.showModal();
    if (banks.length) return;
    const response = await fetch("/api/zone/payment-account");
    const result = await response.json();
    if (response.ok) setBanks(result.banks); else setMessage(result.error);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const body = { zone, owner, ...Object.fromEntries(new FormData(event.currentTarget)) };
      const response = await fetch("/api/zone/payment-account", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      setMessage(response.ok ? `Account name: ${result.account_name}. Waiting for admin approval.` : result.error);
    } catch { setMessage("Could not send. Please try again."); } finally { setBusy(false); }
  }
  const field = "mt-1 w-full rounded-xl border p-3";
  return <>
    <button type="button" onClick={() => void open()} className="rounded-full bg-[#126b4a] px-4 py-2.5 text-sm font-bold text-white">Set up {zone ?? owner} bank account</button>
    <dialog ref={dialog} aria-label="Bank account" className="m-auto w-[min(32rem,95vw)] rounded-3xl p-6 backdrop:bg-black/50">
      <button type="button" className="float-right text-sm underline" onClick={() => dialog.current?.close()}>Close</button>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <label className="block">Business name<input name="business_name" required minLength={3} className={field} /></label>
        <label className="block">Bank<select name="bank_code" required className={field}><option value="">Choose a bank</option>{banks.map(bank => <option key={bank.code + bank.name} value={bank.code}>{bank.name}</option>)}</select></label>
        <label className="block">Account number<input name="account_number" required inputMode="numeric" pattern="\d{10}" className={field} /></label>
        <button disabled={busy} className="rounded-full bg-[#126b4a] px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? "Checking…" : "Submit"}</button>
        {message && <p role="status">{message}</p>}
      </form>
    </dialog>
  </>;
}
