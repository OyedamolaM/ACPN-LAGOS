"use client";

import { useCallback, useRef, useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useDirectoryPage } from "@/components/ui/use-directory-page";
import { PharmacyDetailsDialog, type PharmacySelection } from "@/components/admin/pharmacy-details-dialog";
import { loadImportedPharmacies } from "@/lib/imported-roster-report";

type ImportedPharmacy = { registry_key: string; member_name: string; premise_name: string; zone: string; email: string; phone: string; total_count: number };
export function ImportedPharmacies() {
  const [search, setSearch] = useState("");
  const [zone, setZone] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected,setSelected]=useState<PharmacySelection|null>(null);
  const [refresh,setRefresh]=useState(0);
  const cachedRows=useRef<ReturnType<typeof loadImportedPharmacies>|null>(null);
  const fetchPage = useCallback(async () => {
      const client = createSupabaseBrowserClient();
      const result = await client.rpc("admin_imported_pharmacies", { zone_filter: zone, search_text: search, page_size: 50, page_offset: offset });
      let records: ImportedPharmacy[];
      if (result.error && ["PGRST202", "42883"].includes(result.error.code)) {
        if(!cachedRows.current)cachedRows.current=loadImportedPharmacies(client).catch(error=>{cachedRows.current=null;throw error;});
        const all = (await cachedRows.current).filter(row => (!zone.trim() || row.zone.trim().toLowerCase() === zone.trim().toLowerCase()) && (!search.trim() || `${row.member_name} ${row.registry_key} ${row.premise_name} ${row.zone}`.toLowerCase().includes(search.trim().toLowerCase())));
        records = all.slice(offset, offset + 50).map(row => ({ ...row, total_count: all.length }));
      } else { if (result.error) throw result.error; records = (result.data ?? []) as ImportedPharmacy[]; }
      return {rows:records,hasMore:offset+records.length<Number(records[0]?.total_count??0)};
  }, [search,zone,offset]);
  const {rows,hasMore,busy,error}=useDirectoryPage(fetchPage,"Imported pharmacies could not be loaded. Refresh and confirm your administrator access.",refresh);
  const total=Number(rows[0]?.total_count??0);
  function reload(){cachedRows.current=null;setRefresh(value=>value+1);}
  function filter(event: FormEvent) { event.preventDefault(); setOffset(0); setRefresh(value=>value+1); }
  return <section className="mb-7 rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
    <h2 className="text-xl font-extrabold">Pharmacies from member records</h2>
    <p className="mt-2 text-sm leading-6 text-[#68756e]">Pharmacies already saved from your Excel member list. No separate pharmacy upload is needed. Select a pharmacy to see its details.</p>
    <form onSubmit={filter} className="mt-5 flex flex-wrap items-end gap-3">
      <label className="flex-1 text-sm font-semibold">Find pharmacy or member<input value={search} onChange={event => {setSearch(event.target.value);setOffset(0);}} className="mt-1 block w-full rounded-xl border border-[#dfe6df] p-3 font-normal"/></label>
      <label className="text-sm font-semibold">Zone<input value={zone} onChange={event => {setZone(event.target.value);setOffset(0);}} placeholder="All zones" className="mt-1 block w-full rounded-xl border border-[#dfe6df] p-3 font-normal"/></label>
      <button disabled={busy} className="rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Search</button>
      <button type="button" disabled={busy} onClick={reload} className="rounded-full border px-5 py-3 text-sm font-semibold disabled:opacity-50">Refresh</button>
    </form>
    {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff1f0] p-4 text-sm text-[#ac332b]">{error}</p>}
    <p role="status" className="mt-4 text-sm text-[#68756e]">{busy ? "Loading imported pharmaciesâ€¦" : `${total} imported pharmacy records${zone ? ` in ${zone}` : ""}`}</p>
    {!busy && !error && !rows.length && <p className="mt-4 text-sm">No imported pharmacies match. Check that the Pharmacy name and Zone columns were selected when importing.</p>}
    <div className="mt-4 grid gap-3 md:grid-cols-2">{rows.map(row => <article key={`${row.registry_key}:${row.premise_name}`} className="min-w-0 rounded-2xl border border-[#e4e9e1] p-4">
      <span className="rounded-full bg-[#edf5ec] px-3 py-1 text-xs font-bold text-[#126b4a]">Imported from Excel</span>
      <h3 className="mt-3 break-words font-bold"><button type="button" className="text-left hover:underline" onClick={()=>setSelected({registryKey:row.registry_key,name:row.premise_name,zone:row.zone,memberName:row.member_name,email:row.email,phone:row.phone})}>{row.premise_name}</button></h3><p className="mt-2 text-sm"><strong>Zone:</strong> {row.zone || "Not supplied"}</p>
      <p className="mt-2 break-words text-sm">Member: {row.member_name}</p><p className="mt-1 text-xs text-[#68756e]">PCN / roster reference: {row.registry_key}</p>
      {row.email && <p className="mt-2 break-words text-sm">{row.email}</p>}{row.phone && <p className="mt-1 text-sm">{row.phone}</p>}
      <button type="button" className="mt-4 text-sm font-bold text-[#126b4a] underline" onClick={()=>setSelected({registryKey:row.registry_key,name:row.premise_name,zone:row.zone,memberName:row.member_name,email:row.email,phone:row.phone})}>View pharmacy details</button>
    </article>)}</div>
    <div className="mt-5 flex justify-between gap-3"><button type="button" disabled={busy || offset === 0} onClick={() => setOffset(value => Math.max(0, value - 50))} className="rounded-full border px-4 py-2 text-sm disabled:opacity-40">Previous</button><button type="button" disabled={busy || !hasMore} onClick={() => setOffset(value => value + 50)} className="rounded-full border px-4 py-2 text-sm disabled:opacity-40">Next</button></div>
    {selected&&<PharmacyDetailsDialog selection={selected} onClose={()=>setSelected(null)}/>}
  </section>;
}
