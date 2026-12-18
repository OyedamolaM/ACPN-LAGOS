"use client";

import { useState } from "react";
import { emailSettingsSchema, type EmailSettings, type EmailStatus } from "@/lib/messaging/email-controls";
import { messagingApi } from "./messaging-api";

const labels: { key: keyof Omit<EmailSettings, "warmup_enabled">; label: string; min: number; max: number; step: number }[] = [
  { key: "daily_limit", label: "Daily allowance (editable)", min: 10, max: 10000, step: 1 },
  { key: "maximum_limit", label: "Maximum daily allowance", min: 10, max: 10000, step: 1 },
  { key: "batch_size", label: "Attempts before delivery check", min: 10, max: 500, step: 1 },
  { key: "review_minutes", label: "Minimum review wait (minutes)", min: 1, max: 60, step: 1 },
  { key: "growth_percent", label: "Increase per healthy day (%)", min: 1, max: 100, step: 1 },
  { key: "minimum_sample", label: "Minimum sample for bounce checks / increases", min: 10, max: 1000, step: 1 },
  { key: "bounce_percent", label: "Pause at bounce/rejection rate (%)", min: 0.1, max: 10, step: 0.1 },
  { key: "complaint_percent", label: "Pause at spam-complaint rate (%)", min: 0.01, max: 1, step: 0.01 },
];

export function EmailControls({ status, onChanged }: { status: EmailStatus; onChanged: () => void }) {
  const [draft, setDraft] = useState<EmailSettings | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { settings, metrics, batch } = status;
  async function change(action: "settings" | "pause" | "resume") {
    setError(""); setNotice("");
    if (action === "settings") {
      const parsed = emailSettingsSchema.safeParse(draft);
      if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    }
    setBusy(true);
    try {
      await messagingApi("/email-controls", action === "settings" ? { action, options: draft } : { action, note });
      setDraft(null); setNote(""); onChanged();
      setNotice(action === "settings" ? "Email limits saved. Today's usage has been preserved." : action === "pause" ? "Email sending paused. Remaining messages stay queued." : "Email sending resumed with a new monitoring window. Daily usage and unsubscribes are preserved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update email controls."); }
    finally { setBusy(false); }
  }
  const awaitingBatch = Boolean(batch && batch.used >= batch.size);
  const state = settings.paused ? "Paused" : status.remaining === 0 ? "Daily allowance reached" : awaitingBatch ? "Waiting for batch results" : "Ready within daily allowance";
  return <section aria-label="Email sending protections" className="mt-6 rounded-3xl border border-[#e4e9e1] bg-white p-6 sm:p-8">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Email sending protections</h2><span role="status" className={`rounded-full px-4 py-2 text-xs font-semibold ${settings.paused ? "bg-[#fff5f1] text-[#9f422e]" : "bg-[#edf5ed] text-[#126b4a]"}`}>{state}</span></div>
    {settings.paused && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-4 text-sm leading-6 text-[#9f422e]">{settings.pause_reason} Unsent emails remain queued.</p>}
    <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[
      ["Submitted today", status.sent_today], ["Daily allowance", status.allowance], ["Allowance remaining", status.remaining], ["Emails queued", status.queued],
    ].map(([label, value]) => <div key={label} className="rounded-2xl bg-[#f7f8f4] p-4"><p className="text-xs text-[#68756e]">{label}</p><p className="mt-2 text-2xl font-extrabold">{value}</p></div>)}</div>
    <p className="mt-3 text-xs leading-5 text-[#68756e]">{status.used} allowance slots used or reserved today across all campaigns. Reservations include uncertain or rejected attempts, so remaining allowance can be lower than submitted count. Resets at midnight Lagos time. SMS and WhatsApp continue independently.</p>
    <div className="mt-5 rounded-2xl bg-[#f7f8f4] p-4"><h3 className="text-sm font-bold">Same-day batch checks</h3><p className="mt-2 text-sm leading-6">Send up to {settings.batch_size} attempts, then wait at least {settings.review_minutes} minutes after the final attempt and require 80% confirmed delivered before the next batch. Healthy batches continue on the same day within your daily allowance.</p>{batch && <><p className="mt-3 text-sm font-semibold">Current batch: {batch.used}/{batch.size} attempts · {batch.delivered} confirmed delivered · {batch.bounced} hard bounces · {batch.complaints} complaints</p>{awaitingBatch && <p role="status" className="mt-2 text-sm leading-6 text-[#68756e]">Next batch needs at least {Math.ceil(batch.used * 0.8)} confirmed deliveries, no in-flight requests, rates below the safety thresholds, and a check after {new Date(batch.review_after).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "short", timeStyle: "short" })} WAT. Pending reports keep emails queued; they do not count as bounces.</p>}</>}<p className="mt-2 text-xs text-[#68756e]">Delivery and complaint reports can arrive late. Passing one batch does not guarantee that later batches will be safe.</p></div>
    <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4"><p>Hard bounces: <strong>{metrics.bounced}</strong> ({metrics.bounce_rate}%)</p><p>Provider rejections: <strong>{metrics.rejected}</strong></p><p>Spam complaints: <strong>{metrics.complaints}</strong> ({metrics.complaint_rate}%)</p><p>Delivery reports: <strong>{metrics.reported}/{metrics.submitted}</strong></p></div>
    <p className="mt-3 text-xs leading-5 text-[#68756e]">Checks cover submissions since the last resume, up to seven days. An unconfirmed delivery is not counted as a bounce. Missing reports on enough emails older than 24 hours pause sending for review.</p>
    <p className="mt-3 text-sm leading-6 text-[#68756e]">{settings.warmup_enabled ? `Automatic increases are enabled: up to ${settings.growth_percent}% per eligible day, capped at ${settings.maximum_limit}. An increase needs at least ${settings.minimum_sample} submissions the previous day, 80% confirmed delivered and rates below both thresholds.` : "Automatic increases are off. The fixed daily allowance and safety checks still apply."} These controls reduce risk; they do not guarantee inbox placement.</p>
    <button type="button" disabled={busy} onClick={() => setDraft(draft ? null : { daily_limit: settings.daily_limit, maximum_limit: settings.maximum_limit, warmup_enabled: settings.warmup_enabled, growth_percent: settings.growth_percent, minimum_sample: settings.minimum_sample, bounce_percent: settings.bounce_percent, complaint_percent: settings.complaint_percent, batch_size: settings.batch_size, review_minutes: settings.review_minutes })} className="mt-5 rounded-full border border-[#dfe6df] px-5 py-3 text-sm font-semibold disabled:opacity-40">{draft ? "Close settings" : "Edit email limits"}</button>
    {draft && <form onSubmit={event => { event.preventDefault(); void change("settings"); }} className="mt-5 rounded-2xl border border-[#e4e9e1] p-5"><fieldset disabled={busy}><label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={draft.warmup_enabled} onChange={event => setDraft({ ...draft, warmup_enabled: event.target.checked })}/>Increase allowance after healthy sending days</label><div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{labels.map(field => <label key={field.key} className="text-sm font-semibold">{field.label}<input required type="number" min={field.min} max={field.max} step={field.step} value={draft[field.key]} onChange={event => setDraft({ ...draft, [field.key]: Number(event.target.value) })} className="mt-2 w-full rounded-xl border border-[#dfe6df] px-4 py-3 font-normal"/></label>)}</div><button className="mt-5 rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-40" disabled={busy}>Save email limits</button></fieldset></form>}
    <div className="mt-6 border-t border-[#eef0ec] pt-5"><label className="block text-sm font-semibold">{settings.paused ? "Review note before resuming" : "Reason for pausing"}<input value={note} onChange={event => setNote(event.target.value)} disabled={busy} minLength={10} maxLength={500} placeholder={settings.paused ? "What you checked or corrected" : "Why email sending should pause"} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3 text-sm font-normal"/></label>{settings.paused && <p className="mt-2 text-xs leading-5 text-[#68756e]">Review the provider reports and fix the cause first. Resuming starts a fresh monitoring window; previous reports remain in history. It does not reset the daily allowance.</p>}<button disabled={busy || note.trim().length < 10} onClick={() => void change(settings.paused ? "resume" : "pause")} className="mt-4 rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-40">{busy ? "Saving…" : settings.paused ? "Resume email after review" : "Pause email sending"}</button></div>
    {notice && <p role="status" className="mt-4 text-sm text-[#126b4a]">{notice}</p>}{error && <p role="alert" className="mt-4 text-sm text-[#9f422e]">{error}</p>}
  </section>;
}
