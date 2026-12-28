"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { NewPharmacyModal } from "@/components/member/new-pharmacy-modal";

type Row = { id: string; premise_name: string; year: number; status: string; member_name: string; pcn: string; note: string; mine: boolean; position_taken: boolean; other_premises: number };
type Found = { pharmacy_id: string; premise_name: string; premise_address: string; zone: string; taken: boolean };
const button = "rounded-full bg-[#126b4a] px-4 py-2 text-sm font-bold text-white";

export function SuperintendentPanel({ admin = false }: { admin?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [found, setFound] = useState<Found[] | null>(null);
  const [term, setTerm] = useState("");
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear + 1);
  const [message, setMessage] = useState("");

  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [changes, setChanges] = useState<{ premise_name: string; year: number }[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const load = useCallback(async () => {
    const client = createSupabaseBrowserClient();
    if (admin) { const result = await client.rpc("superintendent_evidence"); setEvidence(Object.fromEntries(((result.data ?? []) as { id: string; evidence_path: string }[]).map(item => [item.id, item.evidence_path]))); }
    else { const result = await client.rpc("my_change_requests"); setChanges((result.data ?? []) as { premise_name: string; year: number }[]); }
    const { data, error } = await createSupabaseBrowserClient().rpc("superintendent_list");
    if (error) setMessage("Could not load superintendent records.");
    else setRows(((data ?? []) as Row[]).filter(row => admin || row.mine));
  }, [admin]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function run(name: string, args: Record<string, unknown>, done: string) {
    const { error } = await createSupabaseBrowserClient().rpc(name, args);
    setMessage(error ? error.message : done);
    if (!error) { dialog.current?.close(); await load(); }
  }
  useEffect(() => {
    if (term.trim().length < 3) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const { data, error } = await createSupabaseBrowserClient().rpc("search_superintendent_pharmacies", { term, for_year: year });
      if (stale) return;
      setMessage(error ? error.message : "");
      setFound(error ? null : (data as Found[]));
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [term, year]);

  async function request(item: Found) {
    if (file && file.size > 5_242_880) return setMessage("Evidence must be 5 MB or smaller.");
    const client = createSupabaseBrowserClient();
    const { error } = await client.rpc("request_superintendent", { target: item.pharmacy_id, for_year: year });
    if (error) return setMessage(error.message);
    let note = "Request sent for approval.";
    if (file && item.taken) {
      const { data: { user } } = await client.auth.getUser();
      const path = `${user?.id}/${crypto.randomUUID()}`;
      const upload = await client.storage.from("superintendent-evidence").upload(path, file, { contentType: file.type });
      const attached = upload.error ? upload : await client.rpc("attach_superintendent_evidence", { target: item.pharmacy_id, for_year: year, path });
      if (attached.error) note = "Request sent, but the evidence did not upload. Contact an administrator.";
    }
    setFile(null); setMessage(note); dialog.current?.close(); await load();
  }
  async function view(path: string) {
    const tab = window.open("", "_blank");
    const { data, error } = await createSupabaseBrowserClient().storage.from("superintendent-evidence").createSignedUrl(path, 60);
    if (error || !tab) { tab?.close(); return setMessage("Could not open the evidence."); }
    tab.location.href = data.signedUrl;
  }

  return <section className="mx-auto my-6 max-w-5xl rounded-3xl border border-[#e4e9e1] bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-extrabold">{admin ? "Superintendent requests" : "My superintendent positions"}</h2>
      {!admin && <button type="button" className={button} onClick={() => { setMessage(""); setFound(null); setTerm(""); setFile(null); dialog.current?.showModal(); }}>Request position</button>}
    </div>
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
    {changes.map(item => <p key={item.premise_name + item.year} className="mt-3 text-sm text-[#9f422e]">A change was requested for {item.premise_name} ({item.year}). Release the position if you no longer hold it; otherwise an admin will decide.</p>)}
    {!rows.length && <p className="mt-3 text-sm text-[#68756e]">No records yet.</p>}
    {rows.map(row => <div key={row.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#eef0ec] pt-3 text-sm">
      <div>
        <strong>{row.premise_name}</strong> · {row.year} · {row.status}
        {admin && <p>{row.member_name} (PCN {row.pcn}){row.note && `: ${row.note}`}</p>}
        {admin && evidence[row.id] && <button type="button" className="underline" onClick={() => void view(evidence[row.id])}>View evidence</button>}
        {admin && row.position_taken && row.status === "pending" && <p className="text-[#9f422e]">Position is held. Approving replaces the current holder.</p>}
        {admin && row.other_premises > 0 && <p className="text-[#9f422e]">Also approved at {row.other_premises} other premises this year.</p>}
      </div>
      {admin && row.status === "pending" && <div className="flex gap-2">
        <button type="button" className={button} onClick={() => { if (!row.position_taken || confirm("Replace the current superintendent?")) void run("decide_superintendent", { target: row.id, approve: true }, "Approved."); }}>Approve</button>
        <button type="button" onClick={() => void run("decide_superintendent", { target: row.id, approve: false }, "Rejected.")}>Reject</button>
      </div>}
      {!admin && row.status === "approved" && row.year <= thisYear && <button type="button" className={button} onClick={() => void run("renew_superintendent", { target: row.id }, "Renewal sent for approval.")}>Renew for {row.year + 1}</button>}
      {!admin && (row.status === "pending" || row.status === "approved") && <button type="button" className="underline" onClick={() => { if (confirm("Give up this position or request?")) void run("release_superintendent", { target: row.id }, "Released."); }}>Release</button>}
    </div>)}
    <dialog ref={dialog} aria-label="Request superintendent position" className="m-auto max-h-[90vh] w-[min(36rem,95vw)] rounded-3xl p-6 backdrop:bg-black/50">
      <button type="button" className="float-right text-sm underline" onClick={() => dialog.current?.close()}>Close</button>
      <h3 className="font-bold">Find your pharmacy</h3>
      <label className="mt-4 block text-sm">Year
        <select value={year} onChange={event => { setYear(Number(event.target.value)); setFound(null); }} className="ml-2 rounded border p-2"><option>{thisYear}</option><option>{thisYear + 1}</option></select>
      </label>
      <label className="mt-3 block text-sm">Name, address or zone (at least 3 letters)
        <input value={term} onChange={event => setTerm(event.target.value)} className="mt-1 w-full rounded-xl border p-3" />
      </label>
      {message && <p role="alert" className="mt-3 text-sm">{message}</p>}
      {found && !found.length && <p className="mt-3 text-sm">No match.</p>}
      <NewPharmacyModal />
      {found?.map(item => <div key={item.pharmacy_id} className="mt-3 border-t pt-3 text-sm">
        <strong>{item.premise_name}</strong><p>{item.premise_address}, {item.zone}</p>
        {item.taken && <p className="text-[#9f422e]">Someone already holds this position for {year}. An admin will review your change request.</p>}
        {item.taken && <label className="mt-2 block">Evidence (PDF or photo, optional)<input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={event => setFile(event.target.files?.[0] ?? null)} className="mt-1 block" /></label>}
        <button type="button" className={`mt-2 ${button}`} onClick={() => void request(item)}>{item.taken ? "Request change" : "Request position"}</button>
      </div>)}
    </dialog>
  </section>;
}
