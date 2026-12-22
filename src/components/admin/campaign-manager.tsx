"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AcpnLogo } from "@/components/acpn-logo";
import { channels, personalize, type Channel } from "@/lib/messaging/shared";
import { ContactImport } from "./contact-import";
import { messagingApi } from "./messaging-api";
import { EmailControls } from "./email-controls";
import type { EmailStatus } from "@/lib/messaging/email-controls";

type Campaign = { id: string; title: string; subject: string; body: string; email_banner_url: string; email_cta_label: string; email_cta_url: string; channels: Channel[]; zone: string; scheduled_at: string; status: string; counts: Record<string, number>; whatsapp_template_name: string; whatsapp_template_language: string; whatsapp_variables: Record<string, string> };
type Overview = { contacts: number; zones: string[]; campaigns: Campaign[]; providers: Record<Channel, boolean>; worker_last_seen: string | null; worker_ready: boolean; email_controls: EmailStatus | null };
type Audience = { channel: Channel; recipients: number };
type Result = { id: string; full_name: string; channel: Channel; destination: string; status: string; error: string | null };
const inputClass = "mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white px-4 py-3 text-sm font-normal outline-none focus:border-[#126b4a]";
const buttonClass = "rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-40";
const channelName = (channel: Channel) => channel === "whatsapp" ? "WhatsApp" : channel === "sms" ? "SMS" : "Email";
const dateText = (value: string) => new Date(value).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });

export function CampaignManager() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{ campaign: Campaign; audience: Audience[] } | null>(null);
  const [results, setResults] = useState<{ campaign: Campaign; rows: Result[]; page: number; hasMore: boolean } | null>(null);
  const reload = useCallback(() => setRefresh(value => value + 1), []);
  useEffect(() => {
    let active = true;
    messagingApi("").then(data => { if (active) { setOverview(data); setError(""); } }).catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [refresh]);
  useEffect(() => { const timer = setInterval(reload, 15000); return () => clearInterval(timer); }, [reload]);

  async function action(campaign: Campaign, kind: "preview" | "launch" | "cancel", count?: number) {
    setBusy(true); setError(""); setNotice("");
    try {
      const data = await messagingApi("/campaign", { id: campaign.id, action: kind, expected_count: count });
      if (kind === "preview") setReview({ campaign, audience: data.audience });
      else { setReview(null); setNotice(kind === "launch" ? `${data.queued} messages queued. The worker will send them when due.` : "Campaign cancelled. Messages already handed to a provider cannot be recalled."); reload(); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Campaign action failed."); }
    finally { setBusy(false); }
  }
  async function inspect(campaign: Campaign, page = 0) {
    setBusy(true); setError("");
    try { const data = await messagingApi(`/results?id=${campaign.id}&page=${page}`); setResults({ campaign, rows: data.results, page, hasMore: data.hasMore }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load sending results."); }
    finally { setBusy(false); }
  }
  const total = review?.audience.reduce((sum, item) => sum + Number(item.recipients), 0) ?? 0;
  return <main className="min-h-screen bg-[#f7f8f4] px-5 py-8 sm:px-8"><div className="mx-auto max-w-7xl">
    <Link href="/admin" className="text-sm font-semibold text-[#126b4a]">← Feedback overview</Link>
    <header className="mt-6 flex items-center gap-4"><AcpnLogo/><div><p className="text-xs font-bold tracking-widest text-[#126b4a]">ACPN LAGOS · CEC 2027</p><h1 className="mt-1 text-3xl font-extrabold">Member campaigns</h1><p className="mt-2 text-sm text-[#68756e]">Import your association list and automate conference publicity.</p></div></header>
    {error && <div role="alert" className="mt-6 rounded-xl border border-[#f0d1c7] bg-white p-4 text-sm text-[#9f422e]">{error}<button onClick={reload} className="ml-3 underline">Refresh</button></div>}
    {notice && <p role="status" className="mt-5 rounded-xl bg-[#eaf3ec] p-4 text-sm text-[#126b4a]">{notice}</p>}
    <section aria-label="Sending setup" className="mt-7 rounded-3xl border border-[#e4e9e1] bg-white p-6"><div className="flex flex-wrap items-center justify-between gap-4"><p className="font-bold">{overview ? `${overview.contacts} imported members` : "Loading campaign setup…"}</p><button onClick={reload} className="text-sm font-semibold text-[#126b4a] underline">Refresh status</button></div><div className="mt-4 flex flex-wrap gap-3">{channels.map(channel => <span key={channel} className="rounded-full bg-[#f7f8f4] px-4 py-2 text-xs">{channelName(channel)} · {overview ? overview.providers[channel] ? "Credentials configured" : "Setup needed" : "Loading"}</span>)}<span className="rounded-full bg-[#f7f8f4] px-4 py-2 text-xs">Sending worker · {overview?.worker_ready ? "Connected" : "Awaiting scheduler"}</span></div><p className="mt-3 text-xs leading-5 text-[#68756e]">Email uses Brevo, SMS uses Termii and WhatsApp uses Meta Cloud API. WhatsApp requires an active number and approved template.{overview?.worker_last_seen && ` Worker last checked in: ${dateText(overview.worker_last_seen)} WAT.`}</p></section>
    {overview?.email_controls && <EmailControls status={overview.email_controls} onChanged={reload}/>}
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-2"><ContactImport onImported={reload}/><CampaignComposer zones={overview?.zones ?? []} onSaved={() => { setNotice("Draft saved. Review its audience below before scheduling."); reload(); }}/></div>
    <section className="mt-6 rounded-3xl border border-[#e4e9e1] bg-white p-6 sm:p-8"><h2 className="text-xl font-bold">Campaigns</h2><p className="mt-2 text-sm text-[#68756e]">Counts refresh every 15 seconds. Accepted means the provider received the request; delivered requires a delivery report.</p>
      {overview && overview.campaigns.length === 0 && <p className="py-8 text-sm text-[#68756e]">No campaigns yet. Import your members and create your first draft.</p>}
      <div className="mt-5 space-y-4">{overview?.campaigns.map(campaign => <article key={campaign.id} className="rounded-2xl border border-[#e4e9e1] p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-bold">{campaign.title}</h3><p className="mt-1 text-xs text-[#68756e]">{campaign.channels.map(channelName).join(" + ")} · {campaign.zone || "All zones"} · {dateText(campaign.scheduled_at)} WAT</p></div><span className="rounded-full bg-[#edf5ed] px-3 py-1 text-xs capitalize text-[#126b4a]">{campaign.status}</span></div><div className="mt-4 flex flex-wrap gap-3 text-xs">{Object.entries(campaign.counts).map(([status, count]) => <span key={status} className="rounded-lg bg-[#f7f8f4] px-3 py-2 capitalize">{status === "review" ? "Needs review" : status}: {count}</span>)}</div><div className="mt-4 flex flex-wrap gap-3">{campaign.status === "draft" && <button disabled={busy} onClick={() => void action(campaign, "preview")} className={buttonClass}>Review and schedule</button>}{["draft", "scheduled"].includes(campaign.status) && <button disabled={busy} onClick={() => void action(campaign, "cancel")} className="rounded-full border border-[#dfe6df] px-5 py-3 text-sm disabled:opacity-40">Cancel campaign</button>}{campaign.status !== "draft" && <button disabled={busy} onClick={() => void inspect(campaign)} className="rounded-full border border-[#dfe6df] px-5 py-3 text-sm disabled:opacity-40">View recipients and results</button>}</div></article>)}</div>
    </section>
    {review && <section aria-label="Review campaign before scheduling" className="mt-6 rounded-3xl border-2 border-[#126b4a] bg-white p-6 sm:p-8"><h2 className="text-xl font-bold">Review: {review.campaign.title}</h2><p className="mt-3 text-sm">{total} messages to eligible contacts. A member can receive one message on each selected channel. Provider charges apply.</p><div className="mt-3 flex flex-wrap gap-4 text-sm">{review.audience.map(item => <span key={item.channel}>{channelName(item.channel)}: {item.recipients}</span>)}</div><p className="mt-3 text-sm">Scheduled for {dateText(review.campaign.scheduled_at)} WAT. If this time has passed, sending begins on the next worker run.</p><p className="mt-4 whitespace-pre-wrap rounded-xl bg-[#f7f8f4] p-4 text-sm leading-6">{personalize(review.campaign.body, { full_name: "Member", zone: review.campaign.zone || "your zone" })}</p>{review.campaign.channels.includes("whatsapp") && <p className="mt-3 text-sm">WhatsApp sends approved Meta template {review.campaign.whatsapp_template_name} ({review.campaign.whatsapp_template_language}) with these variables: {JSON.stringify(review.campaign.whatsapp_variables)}. Its approved content determines the final message.</p>}<div className="mt-5 flex flex-wrap gap-3"><button disabled={busy || total === 0} onClick={() => void action(review.campaign, "launch", total)} className={buttonClass}>Confirm and schedule {total} messages</button><button disabled={busy} onClick={() => setReview(null)} className="rounded-full border px-5 py-3 text-sm">Close review</button></div></section>}
    {results && <section className="mt-6 rounded-3xl border border-[#e4e9e1] bg-white p-6"><div className="flex flex-wrap justify-between gap-3"><h2 className="text-xl font-bold">Results: {results.campaign.title}</h2><button onClick={() => setResults(null)} className="text-sm underline">Close</button></div><div className="mt-4 overflow-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr>{["Member", "Channel", "Destination", "Status", "Details"].map(label => <th key={label} className="p-3">{label}</th>)}</tr></thead><tbody>{results.rows.map(row => <tr key={row.id} className="border-t border-[#e4e9e1]"><td className="p-3">{row.full_name}</td><td className="p-3">{channelName(row.channel)}</td><td className="p-3">{row.destination}</td><td className="p-3 capitalize">{row.status === "review" ? "Needs review" : row.status}</td><td className="p-3 text-xs">{row.error || "—"}</td></tr>)}</tbody></table></div><div className="mt-4 flex justify-between"><button disabled={busy || results.page === 0} onClick={() => void inspect(results.campaign, results.page - 1)} className="text-sm underline disabled:opacity-40">Previous</button><button disabled={busy} onClick={() => void inspect(results.campaign, results.page)} className="text-sm underline">Refresh results</button><button disabled={busy || !results.hasMore} onClick={() => void inspect(results.campaign, results.page + 1)} className="text-sm underline disabled:opacity-40">Next</button></div></section>}
  </div></main>;
}

function CampaignComposer({ zones, onSaved }: { zones: string[]; onSaved: () => void }) {
  const [title, setTitle] = useState("CEC 2027 invitation");
  const [subject, setSubject] = useState("You are invited: ACPN Lagos CEC 2027");
  const [body, setBody] = useState("Dear {name},\n\nJoin ACPN Lagos CEC 2027 on March 16–18, 2027 at 10 Degrees Events Centre, Oregun, Lagos.\n\nTheme: Innovate, Lead, Grow: Building a Profitable and Patient-Centred Pharmacy in a Digital Age.\n\nWe look forward to welcoming you!");
  const [selected, setSelected] = useState<Channel[]>(["email"]);
  const [bannerUrl, setBannerUrl] = useState("");
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [ctaLabel, setCtaLabel] = useState("");
  const [ctaUrl, setCtaUrl] = useState("");
  const [zone, setZone] = useState("");
  const [schedule, setSchedule] = useState("");
  const [template, setTemplate] = useState("");
  const [templateLanguage, setTemplateLanguage] = useState("en_US");
  const [variables, setVariables] = useState('{"1":"{name}","2":"{unsubscribe_url}"}');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function uploadBanner(file: File | undefined) {
    if (!file) return;
    setUploadingBanner(true); setError("");
    try {
      const form = new FormData(); form.set("file", file);
      const response = await fetch("/api/admin/messaging/banner", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not upload banner image.");
      setBannerUrl(result.url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not upload banner image."); }
    finally { setUploadingBanner(false); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      let data: unknown = {};
      if (selected.includes("whatsapp")) { try { data = JSON.parse(variables); } catch { throw new Error("WhatsApp variables must be valid JSON."); } }
      await messagingApi("", { title, subject, body, email_banner_url: bannerUrl, email_cta_label: ctaLabel, email_cta_url: ctaUrl, channels: selected, zone, scheduled_at: schedule ? new Date(`${schedule}:00+01:00`).toISOString() : new Date().toISOString(), whatsapp_template_name: template, whatsapp_template_language: templateLanguage, whatsapp_variables: data });
      onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save draft."); }
    finally { setBusy(false); }
  }
  return <section className="rounded-3xl border border-[#e4e9e1] bg-white p-6 sm:p-8"><h2 className="text-xl font-bold">Create a campaign</h2><form onSubmit={save} className="mt-5 space-y-4"><fieldset disabled={busy} className="space-y-4">
    <label className="block text-sm font-semibold">Campaign name<input required value={title} maxLength={180} onChange={event => setTitle(event.target.value)} className={inputClass}/></label>
    <fieldset><legend className="text-sm font-semibold">Send through</legend><div className="mt-3 flex flex-wrap gap-4">{channels.map(channel => <label key={channel} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(channel)} onChange={event => setSelected(event.target.checked ? [...selected, channel] : selected.filter(item => item !== channel))}/>{channelName(channel)}</label>)}</div></fieldset>
    <label className="block text-sm font-semibold">Audience<select value={zone} onChange={event => setZone(event.target.value)} className={inputClass}><option value="">All zones</option>{zones.map(value => <option key={value}>{value}</option>)}</select></label>
    <label className="block text-sm font-semibold">Send at (Lagos time)<input type="datetime-local" step={60} value={schedule} onChange={event => setSchedule(event.target.value)} className={inputClass}/><span className="mt-2 block text-xs font-normal text-[#68756e]">Optional. Leave blank to begin after you confirm and schedule.</span></label>
    {selected.includes("email") && <label className="block text-sm font-semibold">Email subject<input required maxLength={180} value={subject} onChange={event => setSubject(event.target.value)} className={inputClass}/></label>}
    {selected.includes("email") && <div className="space-y-4 rounded-xl bg-[#f7f8f4] p-4"><p className="text-sm font-bold">Email design and marketing material</p><label className="block text-sm font-semibold">Upload banner image (optional)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => void uploadBanner(event.target.files?.[0])} className={inputClass}/><span className="mt-2 block text-xs font-normal leading-5 text-[#68756e]">{uploadingBanner ? "Uploading…" : "JPG, PNG or WebP, up to 3 MB. The uploaded image is stored for use in email."}</span></label><label className="block text-sm font-semibold">Or paste an existing public image URL<input type="url" inputMode="url" placeholder="https://…" value={bannerUrl} onChange={event => setBannerUrl(event.target.value)} className={inputClass}/></label>{bannerUrl && <img src={bannerUrl} alt="Email banner preview" className="max-h-40 max-w-full rounded-lg border border-[#dfe6df] object-contain"/>}<label className="block text-sm font-semibold">Button text (optional)<input maxLength={60} placeholder="Register now" value={ctaLabel} onChange={event => setCtaLabel(event.target.value)} className={inputClass}/></label><label className="block text-sm font-semibold">Button destination (optional)<input type="url" inputMode="url" placeholder="https://…" value={ctaUrl} onChange={event => setCtaUrl(event.target.value)} className={inputClass}/><span className="mt-2 block text-xs font-normal leading-5 text-[#68756e]">Enter both button fields, or leave both blank. They must use HTTPS.</span></label></div>}
    <label className="block text-sm font-semibold">Message / campaign preview<textarea required rows={7} maxLength={3000} value={body} onChange={event => setBody(event.target.value)} className={inputClass}/><span className="mt-2 block text-xs font-normal leading-5 text-[#68756e]">Use {"{name}"} and {"{zone}"} to personalise. Email and SMS include an unsubscribe link. Long SMS messages may cost multiple credits.</span></label>
    {selected.includes("whatsapp") && <div className="space-y-4 rounded-xl bg-[#f7f8f4] p-4"><p className="text-sm leading-6">WhatsApp sends an approved Meta template, rather than the message above. Match body variables to the template and include an opt-out link.</p><label className="block text-sm font-semibold">Approved template name<input required maxLength={200} value={template} onChange={event => setTemplate(event.target.value)} className={inputClass}/></label><label className="block text-sm font-semibold">Template language code<input required maxLength={20} value={templateLanguage} onChange={event => setTemplateLanguage(event.target.value)} className={inputClass}/><span className="mt-2 block text-xs font-normal">For example, en_US. Use the exact language code shown in WhatsApp Manager.</span></label><label className="block text-sm font-semibold">Template body variables (JSON)<textarea rows={3} maxLength={5000} value={variables} onChange={event => setVariables(event.target.value)} className={inputClass}/><span className="mt-2 block text-xs font-normal">Include {"{unsubscribe_url}"} in an approved template body variable so members can opt out.</span></label></div>}
    <button disabled={busy || uploadingBanner || !selected.length} className={buttonClass}>{busy ? "Saving…" : "Save draft"}</button></fieldset>{error && <p role="alert" className="rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}</form></section>;
}
