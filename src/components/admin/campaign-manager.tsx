"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { AcpnLogo } from "@/components/acpn-logo";
import { channels, type Channel } from "@/lib/messaging/shared";
import { ContactImport } from "./contact-import";
import { ManualContactList } from "./manual-contact-list";
import { messagingApi } from "./messaging-api";
import { EmailControls } from "./email-controls";
import { CampaignComposer } from "./campaign-composer";
import type { EmailStatus } from "@/lib/messaging/email-controls";

type ContactList = { id: string; name: string; kind: "import" | "manual"; source_file: string; created_at: string; contact_count: number };
type Campaign = { id: string; title: string; subject: string; body: string; email_banner_url: string; email_cta_label: string; email_cta_url: string; contact_list_id: string | null; channels: Channel[]; zone: string; scheduled_at: string; status: string; counts: Record<string, number>; whatsapp_template_name: string; whatsapp_template_language: string; whatsapp_variables: Record<string, string> };
type Overview = { contacts: number; zones: string[]; lists: ContactList[]; campaigns: Campaign[]; providers: Record<Channel, boolean>; worker_last_seen: string | null; worker_ready: boolean; email_controls: EmailStatus | null; termii_wallet: { balance: number; currency: string } | null; termii_sms_price_per_part: number | null };
type Result = { id: string; full_name: string; channel: Channel; destination: string; status: string; error: string | null; updated_at: string; provider_cost: number | null };
const buttonClass = "rounded-lg bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-40";
const channelName = (channel: Channel) => channel === "whatsapp" ? "WhatsApp" : channel === "sms" ? "SMS" : "Email";
const resultStatus: Record<string, string> = { accepted: "Sent", delivered: "Delivered", failed: "Not delivered", review: "Checking", pending: "Waiting to send", sending: "Sending", suppressed: "Not sent", cancelled: "Cancelled" };
const resultStatusLabel = (row: Pick<Result, "status" | "channel">) => row.status === "accepted" && row.channel === "sms" ? "Sent - awaiting delivery" : resultStatus[row.status] ?? row.status;
const dateText = (value: string) => new Date(value).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });

export function CampaignManager() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<{ campaign: Campaign; rows: Result[]; page: number; hasMore: boolean; smsCost: { total: number; reported_count: number } } | null>(null);
  const [modal, setModal] = useState<"import" | "manual" | "campaign" | "settings" | null>(null);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [rescheduleCampaign, setRescheduleCampaign] = useState<Campaign | null>(null);
  const [activeTab, setActiveTab] = useState<"contacts" | "campaigns" | "settings">("contacts");
  const [campaignFilter, setCampaignFilter] = useState<"all" | "scheduled" | "draft" | "history">("all");
  const [selectedList, setSelectedList] = useState("");
  const composerClose = useRef<(() => void) | null>(null);
  const registerComposerClose = useCallback((close: (() => void) | null) => { composerClose.current = close; }, []);
  const [listView, setListView] = useState<{ list: ContactList; contacts: { id: string; full_name: string; email: string | null; phone: string | null; zone: string; channels: Channel[] }[]; page: number; hasMore: boolean } | null>(null);
  const reload = useCallback(() => setRefresh(value => value + 1), []);
  useEffect(() => {
    let active = true;
    messagingApi("").then(data => { if (active) { setOverview(data); setError(""); } }).catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [refresh]);
  useEffect(() => { const timer = setInterval(reload, 15000); return () => clearInterval(timer); }, [reload]);

  async function action(campaign: Campaign, kind: "cancel") {
    setBusy(true); setError(""); setNotice("");
    try {
      await messagingApi("/campaign", { id: campaign.id, action: kind });
      setNotice("Message cancelled."); reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Campaign action failed."); }
    finally { setBusy(false); }
  }
  async function inspect(campaign: Campaign, page = 0) {
    setBusy(true); setError("");
    try { const data = await messagingApi(`/results?id=${campaign.id}&page=${page}`); setResults({ campaign, rows: data.results, page, hasMore: data.hasMore, smsCost: data.sms_cost_summary }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load sending results."); }
    finally { setBusy(false); }
  }
  const resultCampaignId = results?.campaign.id;
  const resultPage = results?.page;
  useEffect(() => {
    if (!resultCampaignId || resultPage === undefined) return;
    let active = true;
    const refreshResults = async () => {
      try {
        const data = await messagingApi(`/results?id=${resultCampaignId}&page=${resultPage}`);
        if (active) setResults(current => current?.campaign.id === resultCampaignId && current.page === resultPage ? { ...current, rows: data.results, hasMore: data.hasMore, smsCost: data.sms_cost_summary } : current);
      } catch { /* Keep the latest visible results if a refresh is temporarily unavailable. */ }
    };
    const timer = setInterval(() => void refreshResults(), 15000);
    return () => { active = false; clearInterval(timer); };
  }, [resultCampaignId, resultPage]);
  async function openList(list: ContactList, page = 0) {
    setBusy(true); setError("");
    try { const data = await messagingApi(`/list-contacts?list_id=${list.id}&page=${page}`); setListView({ list, contacts: data.contacts, page, hasMore: data.hasMore }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not open this list."); }
    finally { setBusy(false); }
  }
  return <main className="min-h-screen bg-[#f7f8f4] px-5 py-8 sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href="/admin" className="text-sm font-semibold text-[#126b4a]">← Admin home</Link>
    <header className="mt-5 flex items-center gap-4"><AcpnLogo/><div><p className="text-xs font-bold tracking-widest text-[#126b4a]">ACPN LAGOS</p><h1 className="mt-1 text-3xl font-extrabold">Messages</h1></div></header>
    {error && <p role="alert" className="mt-5 rounded-xl bg-white p-4 text-sm text-[#9f422e]">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-xl bg-[#eaf3ec] p-4 text-sm text-[#126b4a]">{notice}</p>}
    <section aria-label="Sending status" className="mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[#e4e9e1] bg-white p-4">
      {channels.map(channel => <span key={channel} className={"rounded-lg px-3 py-2 text-xs " + (overview?.providers[channel] ? "bg-[#edf5ed] text-[#126b4a]" : "bg-[#f7f8f4] text-[#68756e]")}>{channelName(channel)} · {overview ? overview.providers[channel] ? "Ready" : "Needs attention" : "Loading"}</span>)}
      <span className={"rounded-lg px-3 py-2 text-xs " + (overview?.worker_ready ? "bg-[#edf5ed] text-[#126b4a]" : "bg-[#f7f8f4] text-[#68756e]")}>Sending · {overview?.worker_ready ? "Ready" : "Waiting"}</span>
      {overview?.termii_wallet && <span className="rounded-lg bg-[#edf5ed] px-3 py-2 text-xs font-semibold text-[#126b4a]">Termii balance: {new Intl.NumberFormat("en-NG", { style: "currency", currency: overview.termii_wallet.currency }).format(overview.termii_wallet.balance)}</span>}
      <button onClick={reload} className="ml-auto text-sm font-semibold text-[#126b4a] underline">Refresh</button>
    </section>
    <nav aria-label="Message sections" className="mt-6 flex gap-2 border-b border-[#dfe6df]">
      {([["contacts", "People"], ["campaigns", "Messages"], ["settings", "Settings"]] as const).map(([key, label]) => <button key={key} onClick={() => setActiveTab(key)} className={"border-b-2 px-4 py-3 text-sm font-semibold " + (activeTab === key ? "border-[#126b4a] text-[#126b4a]" : "border-transparent text-[#68756e]")}>{label}</button>)}
    </nav>
    {activeTab === "contacts" && <section className="mt-5 rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">People lists</h2><p className="mt-1 text-sm text-[#68756e]">Each import or group is kept separate.</p></div><div className="flex gap-2"><button onClick={() => setModal("manual")} className="rounded-lg border border-[#dfe6df] px-4 py-2.5 text-sm font-semibold">Add people</button><button onClick={() => setModal("import")} className={buttonClass}>Import a list</button></div></div>
      <div className="mt-5 grid gap-3 md:grid-cols-2">{overview?.lists?.map(list => <article key={list.id} className="rounded-2xl border border-[#e4e9e1] p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-bold">{list.name}</h3><p className="mt-1 text-xs text-[#68756e]">{list.kind === "import" ? "Imported list" : "Manual group"} · {list.contact_count} people</p></div><button onClick={() => void openList(list)} className="text-sm font-semibold text-[#126b4a] underline">View people</button></div><button onClick={() => { setSelectedList(list.id); setModal("campaign"); }} className="mt-4 rounded-lg border border-[#dfe6df] px-4 py-2 text-xs font-semibold">Send to this list</button></article>)}</div>
      {overview?.lists?.length === 0 && <p className="mt-8 text-center text-sm text-[#68756e]">No lists yet. Import a workbook or add people.</p>}
    </section>}
    {activeTab === "campaigns" && <section className="mt-5 rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Messages</h2><p className="mt-1 text-sm text-[#68756e]">Send to one of your people lists.</p></div><button onClick={() => { setEditingCampaign(null); setSelectedList(""); setModal("campaign"); }} className={buttonClass}>New message</button></div>
      <div className="mt-5 flex flex-wrap gap-2">{(["all", "scheduled", "draft", "history"] as const).map(filter => <button key={filter} onClick={() => setCampaignFilter(filter)} className={`rounded-lg px-4 py-2 text-xs font-semibold ${campaignFilter === filter ? "bg-[#126b4a] text-white" : "border border-[#dfe6df]"}`}>{filter === "all" ? "All" : filter === "draft" ? "Drafts" : filter === "history" ? "History" : "Scheduled"}</button>)}</div>
      <div className="mt-5 divide-y divide-[#edf0ed]">{overview?.campaigns.filter(campaign => campaignFilter === "all" || campaignFilter === "scheduled" && campaign.status === "scheduled" || campaignFilter === "draft" && campaign.status === "draft" || campaignFilter === "history" && ["completed", "cancelled"].includes(campaign.status)).map(campaign => <article key={campaign.id} className="py-4 first:pt-0"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">{campaign.title}</h3><p className="mt-1 text-xs text-[#68756e]">{overview.lists.find(list => list.id === campaign.contact_list_id)?.name ?? "Previous list"} · {campaign.channels.map(channelName).join(" + ")} {campaign.status === "scheduled" ? `· Scheduled ${dateText(campaign.scheduled_at)}` : ""}</p></div><span className="rounded-lg bg-[#edf5ed] px-3 py-1 text-xs capitalize text-[#126b4a]">{campaign.status === "scheduled" ? "Scheduled" : campaign.status === "draft" ? "Draft" : campaign.status}</span></div><div className="mt-3 flex flex-wrap gap-2">{campaign.status === "draft" && <button disabled={busy} onClick={() => { setEditingCampaign(campaign); setSelectedList(campaign.contact_list_id ?? ""); setModal("campaign"); }} className="rounded-lg border px-4 py-2 text-xs font-semibold">Edit message</button>}{campaign.status === "scheduled" && <button disabled={busy} onClick={() => setRescheduleCampaign(campaign)} className="rounded-lg border px-4 py-2 text-xs font-semibold">Change time</button>}{["draft", "scheduled"].includes(campaign.status) && <button disabled={busy} onClick={() => void action(campaign, "cancel")} className="rounded-lg border px-4 py-2 text-xs">Cancel</button>}{campaign.status !== "draft" && <button disabled={busy} onClick={() => void inspect(campaign)} className="rounded-lg border px-4 py-2 text-xs">View results</button>}</div></article>)}</div>
      {overview?.campaigns.filter(campaign => campaignFilter === "all" || campaignFilter === "scheduled" && campaign.status === "scheduled" || campaignFilter === "draft" && campaign.status === "draft" || campaignFilter === "history" && ["completed", "cancelled"].includes(campaign.status)).length === 0 && <p className="py-8 text-center text-sm text-[#68756e]">No messages here yet.</p>}
    </section>}
    {activeTab === "settings" && <section className="mt-5 flex items-center justify-between rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><div><h2 className="text-xl font-bold">Email settings</h2><p className="mt-1 text-sm text-[#68756e]">Review daily sending and pause controls.</p></div><button onClick={() => setModal("settings")} className={buttonClass}>Open settings</button></section>}
    {modal === "import" && <Modal title="Import a people list" onClose={() => setModal(null)} wide><ContactImport onImported={() => { setModal(null); setNotice("List imported."); reload(); }}/></Modal>}
    {modal === "manual" && <Modal title="Add people" onClose={() => setModal(null)} wide><ManualContactList onSaved={() => { setModal(null); setNotice("Group saved."); reload(); }}/></Modal>}
    {modal === "campaign" && <Modal title={editingCampaign ? "Edit message" : "New message"} onClose={() => { if (composerClose.current) composerClose.current(); else { setModal(null); setEditingCampaign(null); } }} wide><CampaignComposer lists={overview?.lists ?? []} zones={overview?.zones ?? []} initialListId={selectedList} campaign={editingCampaign} registerClose={registerComposerClose} smsPricePerPart={overview?.termii_sms_price_per_part ?? null} onSaved={message => { setModal(null); setEditingCampaign(null); setNotice(message); reload(); }}/></Modal>}
    {modal === "settings" && <Modal title="Email settings" onClose={() => setModal(null)} wide>{overview?.email_controls && <EmailControls status={overview.email_controls} onChanged={reload}/>}</Modal>}
    {listView && <Modal title={listView.list.name} onClose={() => setListView(null)} wide><p className="mb-4 text-sm text-[#68756e]">{listView.list.contact_count} people</p><div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead><tr>{["Name", "Email", "Phone", "Zone", "Can receive"].map(label => <th key={label} className="border-b p-2">{label}</th>)}</tr></thead><tbody>{listView.contacts.map(person => <tr key={person.id} className="border-b border-[#edf0ed]"><td className="p-2">{person.full_name}</td><td className="p-2">{person.email || "—"}</td><td className="p-2"><PhoneEditor id={person.id} phone={person.phone} onSaved={phone => setListView(current => current ? { ...current, contacts: current.contacts.map(row => row.id === person.id ? { ...row, phone } : row) } : current)}/></td><td className="p-2">{person.zone || "—"}</td><td className="p-2">{person.channels.length ? person.channels.map(channelName).join(", ") : "None selected"}</td></tr>)}</tbody></table></div><p className="mt-3 text-xs text-[#68756e]">If a channel is missing, create a new list with Import and select the channels people agreed to receive.</p><div className="mt-4 flex justify-between"><button disabled={busy || listView.page === 0} onClick={() => void openList(listView.list, listView.page - 1)} className="text-sm underline disabled:opacity-40">Previous</button><button disabled={busy || !listView.hasMore} onClick={() => void openList(listView.list, listView.page + 1)} className="text-sm underline disabled:opacity-40">Next</button></div></Modal>}
    {results && <Modal title={"Results: " + results.campaign.title} onClose={() => setResults(null)} wide><section className="mb-5 rounded-xl bg-[#f7f8f4] p-4"><h3 className="font-bold">Message content</h3>{results.campaign.channels.includes("email") && results.campaign.subject && <p className="mt-3 text-sm"><strong>Subject:</strong> {results.campaign.subject}</p>}<p className="mt-3 whitespace-pre-wrap text-sm leading-6">{results.campaign.body}</p>{results.campaign.email_cta_label && <p className="mt-3 text-sm"><strong>Button:</strong> {results.campaign.email_cta_label}{results.campaign.email_cta_url ? ` - ${results.campaign.email_cta_url}` : ""}</p>}{results.campaign.channels.includes("whatsapp") && results.campaign.whatsapp_template_name && <p className="mt-3 text-sm"><strong>WhatsApp template:</strong> {results.campaign.whatsapp_template_name}</p>}<p className="mt-3 text-xs text-[#68756e]">Names and zones are personalized for each recipient.</p></section><p className="mb-3 rounded-xl bg-[#f7f8f4] p-3 text-sm">Termii-reported SMS spend: {results.smsCost.reported_count ? new Intl.NumberFormat("en-NG", { style: "currency", currency: overview?.termii_wallet?.currency ?? "NGN" }).format(Number(results.smsCost.total)) : "Waiting for delivery reports"}{results.smsCost.reported_count > 0 && <span className="ml-2 text-xs text-[#68756e]">({results.smsCost.reported_count} SMS reports)</span>}</p><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr>{["Name", "Channel", "Contact", "Cost", "Status"].map(label => <th key={label} className="border-b p-2">{label}</th>)}</tr></thead><tbody>{results.rows.map(row => <tr key={row.id} className="border-b border-[#edf0ed]"><td className="p-2">{row.full_name}</td><td className="p-2">{channelName(row.channel)}</td><td className="p-2">{row.destination}</td><td className="p-2">{row.channel === "sms" && row.provider_cost != null ? new Intl.NumberFormat("en-NG", { style: "currency", currency: overview?.termii_wallet?.currency ?? "NGN" }).format(Number(row.provider_cost)) : "-"}</td><td className="p-2"><span>{resultStatusLabel(row)}</span>{row.error && <span className="mt-1 block text-xs text-[#68756e]">{row.error}</span>}</td></tr>)}</tbody></table></div><div className="mt-4 flex justify-between"><button disabled={busy || results.page === 0} onClick={() => void inspect(results.campaign, results.page - 1)} className="text-sm underline disabled:opacity-40">Previous</button><button disabled={busy || !results.hasMore} onClick={() => void inspect(results.campaign, results.page + 1)} className="text-sm underline disabled:opacity-40">Next</button></div></Modal>}
    {rescheduleCampaign && <Modal title="Change scheduled time" onClose={() => setRescheduleCampaign(null)}><RescheduleForm campaign={rescheduleCampaign} onSaved={() => { setRescheduleCampaign(null); setNotice("Scheduled time updated."); reload(); }}/></Modal>}
  </div></main>;
}

function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className={`max-h-[92vh] w-full ${wide ? "max-w-4xl" : "max-w-xl"} overflow-y-auto rounded-3xl bg-[#f7f8f4] p-5 shadow-2xl sm:p-7`}>
      <div className="mb-5 flex items-center justify-between gap-4"><h2 className="text-xl font-bold">{title}</h2><button type="button" onClick={onClose} aria-label="Close dialog" className="grid h-10 w-10 place-items-center rounded-lg border border-[#cfd8d0] bg-white text-[#26342c] shadow-sm transition hover:bg-[#edf5ed] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#126b4a]"><X size={19} strokeWidth={2.5}/></button></div>
      {children}
    </section>
  </div>;
}

function PhoneEditor({ id, phone, onSaved }: { id: string; phone: string | null; onSaved: (phone: string | null) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(phone ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true); setError("");
    try {
      const result = await messagingApi("/member", { id, phone: value }, "PATCH");
      setValue(result.phone ?? ""); onSaved(result.phone); setEditing(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save this number."); }
    finally { setBusy(false); }
  }
  return editing ? <div className="min-w-48"><input aria-label="Phone number" value={value} onChange={event => setValue(event.target.value)} placeholder="Phone number" className="w-full rounded-lg border border-[#dfe6df] px-2 py-1.5"/><div className="mt-1 flex gap-2"><button type="button" disabled={busy} onClick={() => void save()} className="text-xs font-semibold text-[#126b4a] underline">{busy ? "Saving…" : "Save"}</button><button type="button" disabled={busy} onClick={() => { setEditing(false); setValue(phone ?? ""); }} className="text-xs underline">Cancel</button></div>{error && <p className="mt-1 text-xs text-[#9f422e]">{error}</p>}</div> : <div className="flex items-center gap-2"><span>{phone || "—"}</span><button type="button" onClick={() => setEditing(true)} className="text-xs font-semibold text-[#126b4a] underline">Edit</button></div>;
}

function RescheduleForm({ campaign, onSaved }: { campaign: Campaign; onSaved: () => void }) {
  const [time, setTime] = useState(() => new Date(new Date(campaign.scheduled_at).getTime() + 60 * 60 * 1000).toISOString().slice(0, 16));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await messagingApi("/campaign", { id: campaign.id, action: "reschedule", scheduled_at: new Date(`${time}:00+01:00`).toISOString() });
      onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not change this time."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={event => void save(event)}><label className="block text-sm font-semibold">New date and time<input required type="datetime-local" value={time} onChange={event => setTime(event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] px-4 py-3"/><span className="mt-2 block text-xs font-normal text-[#68756e]">Lagos time</span></label>{error && <p role="alert" className="mt-3 text-sm text-[#9f422e]">{error}</p>}<button disabled={busy} className="mt-5 rounded-lg bg-[#126b4a] px-5 py-3 text-sm font-bold text-white">{busy ? "Saving…" : "Save new time"}</button></form>;
}
