"use client";

import { useState } from "react";
import { emailSettingsSchema, type EmailSettings, type EmailStatus } from "@/lib/messaging/email-controls";
import { messagingApi } from "./messaging-api";

export function EmailControls({ status, onChanged }: { status: EmailStatus; onChanged: () => void }) {
  const [draft, setDraft] = useState<EmailSettings | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { settings } = status;
  async function change(action: "settings" | "pause" | "resume") {
    setError("");
    if (action === "settings" && !emailSettingsSchema.safeParse(draft).success) { setError("Enter a valid daily limit."); return; }
    setBusy(true);
    try {
      await messagingApi("/email-controls", action === "settings" ? { action, options: draft } : { action, note });
      setDraft(null); setNote(""); onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update email settings."); }
    finally { setBusy(false); }
  }
  const values = [["Sent today", status.sent_today], ["Daily limit", status.allowance], ["Left today", status.remaining], ["Waiting to send", status.queued]] as const;
  return <section className="rounded-2xl bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-bold">Email sending</h3><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${settings.paused ? "bg-[#fff5f1] text-[#9f422e]" : "bg-[#edf5ed] text-[#126b4a]"}`}>{settings.paused ? "Paused" : "On"}</span></div>
    {settings.paused && <p className="mt-3 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">Email sending is paused. Your messages are saved.</p>}
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{values.map(([label, value]) => <div key={label} className="rounded-xl bg-[#f7f8f4] p-3"><p className="text-xs text-[#68756e]">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>)}</div>
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => setDraft(draft ? null : { ...settings })} className="rounded-full border border-[#dfe6df] px-4 py-2.5 text-sm font-semibold">{draft ? "Close limit" : "Change daily limit"}</button><button type="button" disabled={busy} onClick={() => setNote(note ? "" : " ")} className="rounded-full border border-[#dfe6df] px-4 py-2.5 text-sm font-semibold">{settings.paused ? "Resume sending" : "Pause sending"}</button></div>
    {draft && <form onSubmit={event => { event.preventDefault(); void change("settings"); }} className="mt-4 rounded-xl bg-[#f7f8f4] p-4"><label className="block text-sm font-semibold">Emails allowed per day<input type="number" min={10} max={10000} step={1} value={draft.daily_limit} onChange={event => setDraft({ ...draft, daily_limit: Number(event.target.value) })} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 text-sm font-normal"/></label><button disabled={busy} className="mt-3 rounded-full bg-[#126b4a] px-4 py-2.5 text-sm font-bold text-white">Save limit</button></form>}
    {note !== "" && <div className="mt-4 rounded-xl bg-[#f7f8f4] p-4"><label className="block text-sm font-semibold">{settings.paused ? "Why are you resuming?" : "Why are you pausing?"}<input value={note.trimStart()} onChange={event => setNote(event.target.value)} minLength={10} maxLength={500} placeholder="Add a short note" className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 text-sm font-normal"/></label><button disabled={busy || note.trim().length < 10} onClick={() => void change(settings.paused ? "resume" : "pause")} className="mt-3 rounded-full bg-[#126b4a] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40">{settings.paused ? "Resume" : "Pause"}</button></div>}
    {error && <p role="alert" className="mt-3 text-sm text-[#9f422e]">{error}</p>}
  </section>;
}
