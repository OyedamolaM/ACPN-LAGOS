"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Report = { id: string; report_number: string; premise_name: string; address: string; details: string; latitude: number | null; longitude: number | null; status: string; admin_note: string; created_at: string };
type ReportEvent = { id: number; report_id: string; previous_status: string; new_status: string; note: string; created_at: string };

export function PremisesReports() {
  const [rows, setRows] = useState<Report[]>([]);
  const [events, setEvents] = useState<Record<string, ReportEvent[]>>({});
  const [status, setStatus] = useState<Record<string, string>>({});
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: reportError } = await supabase.from("premises_reports")
        .select("id,report_number,premise_name,address,details,latitude,longitude,status,admin_note,created_at")
        .order("created_at", { ascending: false }).limit(300);
      if (reportError) throw reportError;
      const reports = (data ?? []) as Report[];
      setRows(reports);
      if (reports.length) {
        const { data: history, error: historyError } = await supabase.from("premises_report_events")
          .select("id,report_id,previous_status,new_status,note,created_at")
          .in("report_id", reports.map(row => row.id)).order("created_at", { ascending: false });
        if (historyError) throw historyError;
        setEvents((history ?? []).reduce<Record<string, ReportEvent[]>>((grouped, event) => {
          const item = event as ReportEvent;
          (grouped[item.report_id] ??= []).push(item);
          return grouped;
        }, {}));
      } else {
        setEvents({});
      }
      setError("");
    } catch {
      setError("Could not load anonymous reports and their investigation history.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save(row: Report) {
    setBusy(row.id);
    setError("");
    try {
      const { error: updateError } = await createSupabaseBrowserClient().rpc("admin_review_premises_report", {
        target: row.id,
        next_status: status[row.id] ?? row.status,
        note: note[row.id] ?? row.admin_note,
      });
      if (updateError) throw updateError;
      await load();
    } catch {
      setError("Could not save the investigation update.");
    } finally {
      setBusy("");
    }
  }

  return <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
    <div className="flex items-center justify-between"><div><h2 className="text-lg font-extrabold">Anonymous reports</h2><p className="mt-1 text-sm text-[#68756e]">Up to 300 newest reports. Reporter identity is not collected.</p></div><button onClick={() => void load()} aria-label="Refresh reports" className="rounded-full border border-[#dfe6df] p-2"><RefreshCw size={15}/></button></div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}
    {rows.length ? <div className="mt-5 space-y-4">{rows.map(row => <article key={row.id} className="rounded-2xl border border-[#e4e9e1] p-4">
      <div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-bold text-[#126b4a]">{row.report_number} · {new Date(row.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}</p><h3 className="mt-1 font-bold">{row.premise_name}</h3><p className="mt-1 text-sm text-[#68756e]">{row.address}</p></div>{row.latitude !== null && row.longitude !== null && <a target="_blank" rel="noreferrer" href={`https://maps.google.com/?q=${row.latitude},${row.longitude}`} className="h-fit rounded-full border border-[#dfe6df] px-3 py-2 text-xs font-semibold">Open map</a>}</div>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{row.details}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr_auto]"><select value={status[row.id] ?? row.status} onChange={event => setStatus(value => ({ ...value, [row.id]: event.target.value }))} className="rounded-xl border border-[#dfe6df] bg-white px-3 py-2 text-sm"><option value="new">New</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select><textarea maxLength={1500} value={note[row.id] ?? row.admin_note} onChange={event => setNote(value => ({ ...value, [row.id]: event.target.value }))} placeholder="Investigation note" rows={2} className="rounded-xl border border-[#dfe6df] p-3 text-sm"/><button disabled={busy === row.id} onClick={() => void save(row)} className="rounded-full bg-[#126b4a] px-4 py-2 text-sm font-bold text-white">{busy === row.id ? "Saving…" : "Save"}</button></div>
      {!!events[row.id]?.length && <div className="mt-4 border-t border-[#eef0ec] pt-3"><h4 className="text-xs font-bold uppercase tracking-wide text-[#68756e]">Investigation history</h4><ol className="mt-2 space-y-2">{events[row.id].map(event => <li key={event.id} className="text-xs leading-5 text-[#68756e]"><strong className="text-[#315942]">{event.previous_status} → {event.new_status}</strong> · {new Date(event.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}{event.note && <p className="whitespace-pre-wrap">{event.note}</p>}</li>)}</ol></div>}
    </article>)}</div> : <p className="mt-4 rounded-xl bg-[#f7f8f4] p-4 text-sm text-[#68756e]">No reports received.</p>}
  </section>;
}
