"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { channels, type Channel } from "@/lib/messaging/shared";
import { messagingApi } from "./messaging-api";

type ContactList = { id: string; name: string; contact_count: number };
type Campaign = { id: string; title: string; subject: string; body: string; email_banner_url: string; email_cta_label: string; email_cta_url: string; contact_list_id: string | null; channels: Channel[]; zone: string; scheduled_at: string; whatsapp_template_name: string; whatsapp_template_language: string; whatsapp_variables: Record<string, string> };
const inputClass = "mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white px-4 py-3 text-sm font-normal outline-none focus:border-[#126b4a]";
const buttonClass = "rounded-lg bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-40";
const channelName = (channel: Channel) => channel === "whatsapp" ? "WhatsApp" : channel === "sms" ? "SMS" : "Email";
const defaultEmailBody = "Dear {name},\n\nJoin ACPN Lagos CEC 2027 on March 16–18, 2027 at 10 Degrees Events Centre, Oregun, Lagos.\n\nTheme: Innovate, Lead, Grow: Building a Profitable and Patient-Centred Pharmacy in a Digital Age.\n\nWe look forward to welcoming you!";
const defaultSmsBody = "Dear Pharm,\nACPN Lagos CEC 2027: March 16-18. acpnlag.org";
const gsmBasic = new Set(Array.from("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"));
const gsmExtension = new Set(Array.from("^{}\\[~]|€\f"));
function estimateSmsParts(message: string) {
  let gsmUnits = 0;
  let isGsm = true;
  for (const character of message) {
    if (gsmBasic.has(character)) gsmUnits += 1;
    else if (gsmExtension.has(character)) gsmUnits += 2;
    else { isGsm = false; break; }
  }
  const units = isGsm ? gsmUnits : message.length;
  const singleLimit = isGsm ? 160 : 70;
  const multipartLimit = isGsm ? 153 : 67;
  return units <= singleLimit ? 1 : Math.ceil(units / multipartLimit);
}
function localInputValue(date = new Date(Date.now() + 60 * 60 * 1000)) {
  const local = new Date(date.getTime() + 60 * 60 * 1000);
  return local.toISOString().slice(0, 16);
}

export function CampaignComposer({ lists, zones, initialListId, campaign, registerClose, onSaved, smsPricePerPart }: { lists: ContactList[]; zones: string[]; initialListId: string; campaign: Campaign | null; registerClose: (close: (() => void) | null) => void; onSaved: (message: string) => void; smsPricePerPart: number | null }) {
  const [title, setTitle] = useState(campaign?.title ?? "CEC 2027 invitation");
  const [subject, setSubject] = useState(campaign?.subject ?? "You are invited: ACPN Lagos CEC 2027");
  const [body, setBody] = useState(campaign?.body ?? defaultEmailBody);
  const [selected, setSelected] = useState<Channel[]>(campaign?.channels ?? ["email"]);
  const [contactListId, setContactListId] = useState(campaign?.contact_list_id ?? initialListId);
  const [bannerUrl, setBannerUrl] = useState(campaign?.email_banner_url ?? "");
  const [ctaLabel, setCtaLabel] = useState(campaign?.email_cta_label ?? "");
  const [ctaUrl, setCtaUrl] = useState(campaign?.email_cta_url ?? "");
  const [zone, setZone] = useState(campaign?.zone ?? "");
  const [template, setTemplate] = useState(campaign?.whatsapp_template_name ?? "");
  const [templateLanguage, setTemplateLanguage] = useState(campaign?.whatsapp_template_language ?? "en_US");
  const [variables, setVariables] = useState(JSON.stringify(campaign?.whatsapp_variables ?? { "1": "{name}", "2": "{unsubscribe_url}" }, null, 2));
  const draftIdRef = useRef(campaign?.id ?? "");
  const saveQueueRef = useRef<Promise<string>>(Promise.resolve(campaign?.id ?? ""));
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(campaign ? "Saved" : "");
  const [dialog, setDialog] = useState<"schedule" | "image" | "button" | "review" | null>(null);
  const [schedule, setSchedule] = useState(localInputValue(campaign ? new Date(campaign.scheduled_at) : undefined));
  const [uploading, setUploading] = useState(false);
  const smsParts = estimateSmsParts(body.replaceAll("{name}", "Member").replaceAll("{zone}", zone || "Your zone"));
  const [pendingLaunch, setPendingLaunch] = useState<{ scheduledAt: string; label: "sent" | "scheduled"; count: number; smsRecipients: number } | null>(null);

  function toggleChannel(channel: Channel, enabled: boolean) {
    setSelected(current => enabled ? [...new Set([...current, channel])] : current.filter(item => item !== channel));
    if (!campaign && channel === "sms") {
      if (enabled && body === defaultEmailBody) setBody(defaultSmsBody);
      if (!enabled && body === defaultSmsBody) setBody(defaultEmailBody);
    }
  }

  const payload = useCallback((scheduledAt: string) => {
    let parsedVariables: Record<string, string> = {};
    if (selected.includes("whatsapp")) {
      try { parsedVariables = JSON.parse(variables) as Record<string, string>; }
      catch { throw new Error("Check the WhatsApp message details."); }
    }
    return { title, contact_list_id: contactListId, subject: selected.includes("email") ? subject : "", body, email_banner_url: bannerUrl, email_cta_label: ctaLabel, email_cta_url: ctaUrl, channels: selected, zone, scheduled_at: scheduledAt, whatsapp_template_name: template, whatsapp_template_language: templateLanguage, whatsapp_variables: parsedVariables };
  }, [title, contactListId, subject, body, bannerUrl, ctaLabel, ctaUrl, selected, zone, template, templateLanguage, variables]);

  const saveDraft = useCallback((scheduledAt = new Date().toISOString()) => {
    const values = payload(scheduledAt);
    if (!contactListId || !values.title.trim() || !values.body.trim() || !selected.length) throw new Error("Choose a list and complete the message first.");
    const operation = saveQueueRef.current.catch(() => draftIdRef.current).then(async () => {
      setSaving(true); setError(""); setStatus("Saving…");
      try {
        const id = draftIdRef.current;
        if (id) await messagingApi("", { id, ...values }, "PUT");
        else {
          const created = await messagingApi("", values);
          draftIdRef.current = created.id as string;
        }
        setStatus("Saved");
        return draftIdRef.current;
      } finally { setSaving(false); }
    });
    saveQueueRef.current = operation;
    return operation;
  }, [payload, contactListId, selected.length]);

  useEffect(() => {
    const timer = setTimeout(() => { void saveDraft().catch(cause => { setStatus(""); setError(cause instanceof Error ? cause.message : "Could not save this message."); }); }, 900);
    return () => clearTimeout(timer);
  }, [saveDraft]);

  async function prepareLaunch(scheduledAt: string, label: "sent" | "scheduled") {
    setBusy(true); setError("");
    try {
      const id = await saveDraft(scheduledAt);
      const preview = await messagingApi("/campaign", { id, action: "preview" });
      const audience = preview.audience as { channel: string; recipients: number }[];
      const count = audience.reduce((sum, item) => sum + Number(item.recipients), 0);
      if (!count) throw new Error("No one in this list can receive the selected channel. Check that people have an email address or phone number and that they agreed to receive this channel when the list was imported.");
      const smsRecipients = audience.filter(item => item.channel === "sms").reduce((sum, item) => sum + Number(item.recipients), 0);
      setPendingLaunch({ scheduledAt, label, count, smsRecipients });
      setDialog("review");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not review this message."); }
    finally { setBusy(false); }
  }

  async function confirmLaunch() {
    if (!pendingLaunch) return;
    setBusy(true); setError("");
    try {
      const id = draftIdRef.current;
      const result = await messagingApi("/campaign", { id, action: "launch", expected_count: pendingLaunch.count });
      setDialog(null); setPendingLaunch(null);
      onSaved(pendingLaunch.label === "sent" ? `${result.queued} messages sent to the sending queue.` : `Message scheduled for ${new Date(pendingLaunch.scheduledAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not send this message."); }
    finally { setBusy(false); }
  }

  async function uploadImage(file?: File) {
    if (!file) return;
    setUploading(true); setError("");
    try {
      const form = new FormData(); form.set("file", file);
      const response = await fetch("/api/admin/messaging/banner", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add this image.");
      setBannerUrl(result.url); setDialog(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add this image."); }
    finally { setUploading(false); }
  }

  const closeAndSave = useCallback(async () => {
    if (!contactListId) { onSaved("Message closed."); return; }
    try { await saveDraft(); onSaved("Message saved."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save this message."); }
  }, [contactListId, onSaved, saveDraft]);
  useEffect(() => { registerClose(() => { void closeAndSave(); }); return () => registerClose(null); }, [registerClose, closeAndSave]);

  return <form onSubmit={event => event.preventDefault()} className="space-y-4 rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
    <div className="flex items-center justify-between"><h3 className="text-lg font-bold">Message details</h3><span className="text-xs text-[#68756e]">{saving ? "Saving…" : status}</span></div>
    <label className="block text-sm font-semibold">Message name<input required value={title} maxLength={180} onChange={event => setTitle(event.target.value)} className={inputClass}/></label>
    <label className="block text-sm font-semibold">Send to<select required value={contactListId} onChange={event => setContactListId(event.target.value)} className={inputClass}><option value="">Choose a list</option>{lists.map(list => <option key={list.id} value={list.id}>{list.name} ({list.contact_count})</option>)}</select></label>
    <fieldset><legend className="text-sm font-semibold">Send by</legend><div className="mt-2 flex flex-wrap gap-4">{channels.map(channel => <label key={channel} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(channel)} onChange={event => toggleChannel(channel, event.target.checked)}/>{channelName(channel)}</label>)}</div></fieldset>
    <label className="block text-sm font-semibold">Zone<select value={zone} onChange={event => setZone(event.target.value)} className={inputClass}><option value="">All zones</option>{zones.map(value => <option key={value}>{value}</option>)}</select></label>
    {selected.includes("email") && <label className="block text-sm font-semibold">Subject<input required maxLength={180} value={subject} onChange={event => setSubject(event.target.value)} className={inputClass}/></label>}
    <div><div className="flex flex-wrap items-center gap-2"><label htmlFor="campaign-message" className="mr-auto text-sm font-semibold">Message</label>{selected.includes("email") && <><button type="button" onClick={() => setDialog("image")} className="rounded-lg border border-[#dfe6df] px-3 py-1.5 text-xs font-semibold">Add image</button><button type="button" onClick={() => setDialog("button")} className="rounded-lg border border-[#dfe6df] px-3 py-1.5 text-xs font-semibold">Add button</button></>}</div><textarea id="campaign-message" required rows={7} maxLength={3000} value={body} onChange={event => setBody(event.target.value)} className={inputClass}/>{selected.includes("sms") && <><p className="mt-2 text-xs text-[#68756e]">Estimated: {smsParts} SMS {smsParts === 1 ? "part" : "parts"} per person. Personalization can change the estimate.</p>{smsParts > 2 && <p role="status" className="mt-2 rounded-lg bg-[#fff4e5] px-3 py-2 text-xs font-semibold text-[#8a4b08]">This message is over 2 SMS parts per person and may cost more.</p>}</>}{bannerUrl && <div role="img" aria-label="Message image preview" className="mt-3 h-32 max-w-full rounded-xl border border-[#dfe6df] bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url("${bannerUrl}")` }}/>}{ctaLabel && ctaUrl && <p className="mt-2 inline-flex rounded-lg bg-[#edf5ed] px-3 py-2 text-sm text-[#126b4a]">{ctaLabel}</p>}</div>
    {selected.includes("whatsapp") && <div className="space-y-3 rounded-xl bg-[#f7f8f4] p-4"><label className="block text-sm font-semibold">WhatsApp template name<input required value={template} maxLength={200} onChange={event => setTemplate(event.target.value)} className={inputClass}/></label><label className="block text-sm font-semibold">Template language<input required value={templateLanguage} maxLength={20} onChange={event => setTemplateLanguage(event.target.value)} className={inputClass}/></label><label className="block text-sm font-semibold">Template details<textarea rows={3} value={variables} onChange={event => setVariables(event.target.value)} className={inputClass}/></label></div>}
    <div className="flex flex-wrap gap-3 border-t border-[#edf0ed] pt-5"><button type="button" disabled={busy || saving || !contactListId} onClick={() => void prepareLaunch(new Date().toISOString(), "sent")} className={buttonClass}>{busy ? "Sending…" : "Send now"}</button><button type="button" disabled={busy || saving || !contactListId} onClick={() => setDialog("schedule")} className="rounded-lg border border-[#126b4a] px-5 py-3 text-sm font-bold text-[#126b4a]">Schedule</button></div>
    {error && <p role="alert" className="rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}
    {dialog && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDialog(null); }}><section role="dialog" aria-modal="true" className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl sm:p-7">
      {dialog === "schedule" && <><h3 className="text-lg font-bold">Schedule message</h3><label className="mt-4 block text-sm font-semibold">Date and time<input type="datetime-local" required value={schedule} min={localInputValue(new Date())} onChange={event => setSchedule(event.target.value)} className={inputClass}/><span className="mt-2 block text-xs font-normal text-[#68756e]">Lagos time</span></label><div className="mt-5 flex gap-3"><button type="button" disabled={busy || !schedule} onClick={() => void prepareLaunch(new Date(`${schedule}:00+01:00`).toISOString(), "scheduled")} className={buttonClass}>{busy ? "Scheduling…" : "Review schedule"}</button><button type="button" onClick={() => setDialog(null)} className="rounded-lg border px-5 py-3 text-sm">Back</button></div></>}
      {dialog === "review" && pendingLaunch && <><h3 className="text-lg font-bold">Review before sending</h3><p className="mt-3 text-sm">This will send {pendingLaunch.count} messages{pendingLaunch.label === "scheduled" ? ` on ${new Date(pendingLaunch.scheduledAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })}` : " now"}.</p>{pendingLaunch.smsRecipients > 0 && <div className="mt-4 rounded-xl bg-white p-4"><p className="text-sm">SMS: {pendingLaunch.smsRecipients} people x {smsParts} {smsParts === 1 ? "part" : "parts"} each</p><p className="mt-2 text-sm font-bold">Est. cost: {smsPricePerPart ? new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(pendingLaunch.smsRecipients * smsParts * smsPricePerPart) : "Unavailable"}</p>{smsPricePerPart && <p className="mt-1 text-xs text-[#68756e]">Uses the configured Termii price per SMS part; actual charges may vary.</p>}{smsParts > 2 && <p className="mt-2 text-xs font-semibold text-[#8a4b08]">This message is over 2 SMS parts per person and may cost more.</p>}</div>}<div className="mt-5 flex gap-3"><button type="button" disabled={busy} onClick={() => void confirmLaunch()} className={buttonClass}>{busy ? "Sending..." : pendingLaunch.label === "sent" ? `Confirm and send ${pendingLaunch.count}` : "Confirm schedule"}</button><button type="button" disabled={busy} onClick={() => { setDialog(null); setPendingLaunch(null); }} className="rounded-lg border px-5 py-3 text-sm">Back</button></div></>}
      {dialog === "image" && <><h3 className="text-lg font-bold">Add image</h3><label className="mt-4 block text-sm font-semibold">Choose image<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={event => void uploadImage(event.target.files?.[0])} className={inputClass}/></label><div className="mt-5 flex gap-3"><button type="button" onClick={() => setDialog(null)} className="rounded-lg border px-5 py-3 text-sm">Close</button>{bannerUrl && <button type="button" onClick={() => { setBannerUrl(""); setDialog(null); }} className="rounded-lg border px-5 py-3 text-sm">Remove image</button>}</div></>}
      {dialog === "button" && <><h3 className="text-lg font-bold">Add button</h3><label className="mt-4 block text-sm font-semibold">Button text<input maxLength={60} value={ctaLabel} onChange={event => setCtaLabel(event.target.value)} placeholder="Register now" className={inputClass}/></label><label className="mt-3 block text-sm font-semibold">Button link<input type="url" inputMode="url" value={ctaUrl} onChange={event => setCtaUrl(event.target.value)} placeholder="https://" className={inputClass}/></label><div className="mt-5 flex gap-3"><button type="button" onClick={() => setDialog(null)} className={buttonClass}>Done</button><button type="button" onClick={() => { setCtaLabel(""); setCtaUrl(""); setDialog(null); }} className="rounded-lg border px-5 py-3 text-sm">Remove button</button></div></>}
    </section></div>}
  </form>;
}
