"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, LoaderCircle } from "lucide-react";
import { buildRoster, type RosterRecord } from "@/lib/roster-rows";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Sheet = { headers: string[]; rows: string[][] };
type ImportIssue = { row_number: number; reason: string; raw_record: Record<string, string> };
type StoredIssue = { id: string; source_file: string; row_number: number; reason: string; raw_record: Record<string, string>; created_at: string };
type Field = Exclude<keyof RosterRecord,"source_pcn_number">;
const fields: [Field, string][] = [["pcn_number", "PCN number"], ["full_name", "Member name"], ["email", "Email"], ["phone", "Telephone"], ["zone", "Zone"], ["premise_name", "Pharmacy name"]];
const aliases: Record<Field, string[]> = { pcn_number: ["pcn", "pcnno", "pcnnumber", "pcnregistrationnumber"], full_name: ["name", "fullname", "membername", "superintendentpharmacist"], email: ["email", "emailaddress"], phone: ["telephone", "phone", "phonenumber", "mobile"], zone: ["zone", "zones", "zoneofpractice", "practicezone", "pharmacyzone", "zonalbranch"], premise_name: ["pharmacyname", "premisename", "premisesname", "premises", "pharmacy", "nameofpharmacy", "nameofpremises"] };
const normalizeHeader = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false; const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) { const char = source[i];
    if (quoted) { if (char === '"' && source[i + 1] === '"') { cell += '"'; i++; } else if (char === '"') quoted = false; else cell += char; }
    else if (char === '"') quoted = true; else if (char === ",") { row.push(cell.trim()); cell = ""; }
    else if (char === "\n" || char === "\r") { if (char === "\r" && source[i + 1] === "\n") i++; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; } else cell += char;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); return rows;
}

export function MemberRegistryImport() {
  const router = useRouter();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [sourceFile, setSourceFile] = useState("");
  const [exceptions, setExceptions] = useState<StoredIssue[]>([]);
  const [mapping, setMapping] = useState<Record<Field, number>>({ pcn_number: -1, full_name: -1, email: -1, phone: -1, zone: -1, premise_name: -1 });
  const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(""); const [error, setError] = useState("");
  const [progress,setProgress]=useState<{stage:string;done:number;total:number;inserted:number;duplicates:number;failed:boolean}|null>(null);
  const [confirmedPaid2026,setConfirmedPaid2026]=useState(true);
  const [accountRows,setAccountRows]=useState<RosterRecord[]>([]);
  const { preview, levies } = useMemo(() => {
    const rows = sheet?.rows ?? [];
    const column = (name: string) => (sheet?.headers ?? []).findIndex(header => normalizeHeader(header) === name);
    const [state, building, national, year] = ["statedues", "buildinglevy", "nationalacpndues", "membershipyear"].map(column);
    const input = rows.map(cells => Object.fromEntries(fields.map(([key]) => [key, cells[mapping[key]] ?? ""])) as RosterRecord);
    const { records, notes, keyed, duplicates } = buildRoster(input);
    const issues: ImportIssue[] = notes.map(({ index, reason }) => ({ row_number: index + 2, reason, raw_record: Object.fromEntries((sheet?.headers ?? []).map((header, i) => [header.slice(0, 100), (rows[index][i] ?? "").slice(0, 1000)])) }));
    const levies = keyed.map((row, index) => {
      const paid = (i: number) => (rows[index][i] ?? "").trim().toLowerCase() === "paid";
      const membershipYear=Number(rows[index][year])||2026;const confirmed=confirmedPaid2026&&membershipYear===2026;
      return { ...row, membership_year:membershipYear, state_paid:confirmed||paid(state), building_levy_paid:confirmed||paid(building), national_paid:confirmed||paid(national) };
    }).filter(row => row.state_paid || row.building_levy_paid || row.national_paid);
    return { preview: { records, issues, duplicates }, levies };
  }, [sheet, mapping, confirmedPaid2026]);

  async function readFile(file?: File) {
    if (!file) return; setBusy(true); setError(""); setNotice(""); setProgress(null); setAccountRows([]); setSheet(null);
    try {
      if (file.size > 2_000_000) throw new Error("Roster file must be 2 MB or smaller.");
      let headers: string[], rows: string[][];
      if (file.name.toLowerCase().endsWith(".csv")) { const data = parseCsv(await file.text()); if (data.length < 2 || data.length > 10_001 || data.some(cells => cells.length > 50)) throw new Error("CSV needs a header and up to 10,000 records, with at most 50 columns."); headers = data[0]; rows = data.slice(1); }
      else if (file.name.toLowerCase().endsWith(".xlsx")) { const body = new FormData(); body.set("file", file); const response = await fetch("/api/admin/messaging/excel", { method: "POST", body }); const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Could not read workbook."); ({ headers, rows } = result as Sheet); }
      else throw new Error("Choose an Excel .xlsx or CSV file.");
      setSourceFile(file.name.slice(0,200)); setSheet({ headers, rows }); setMapping(Object.fromEntries(fields.map(([key]) => [key, headers.findIndex(header => aliases[key].includes(normalizeHeader(header)))])) as Record<Field, number>);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not read the roster."); } finally { setBusy(false); }
  }

  async function importRows() {
    setBusy(true);setError("");setNotice("");setAccountRows([]);
    let inserted=0,duplicates=preview.duplicates,processed=0;
    const total=preview.records.length;
    const keys=new Map<string,string>();
    const warnings:string[]=[];
    const report=(stage:string,done:number,count:number,failed=false)=>setProgress({stage,done,total:count,inserted,duplicates,failed});
    try{
      const supabase=createSupabaseBrowserClient();
      for(let offset=0;offset<total;offset+=200){
        const batch=preview.records.slice(offset,offset+200);
        report(`Saving member records: ${offset+1}-${offset+batch.length} of ${total}`,processed,total);
        const response=await fetch("/api/admin/members/import",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({rows:batch,phase:"records"}),signal:AbortSignal.timeout(60000)});
        const result=await response.json();
        if(!response.ok)throw new Error(result.error??`Batch ${offset+1}-${offset+batch.length} could not be saved.`);
        inserted+=Number(result.imported)||0;duplicates+=Number(result.duplicates)||0;
        for(const record of result.records??[])keys.set(batch[record.index].pcn_number,record.registry_key);
        processed+=batch.length;report("Saving member records",processed,total);
      }
      const saved=preview.records.map(row=>({...row,pcn_number:keys.get(row.pcn_number)??row.pcn_number}));
      setAccountRows(saved);
      for(let offset=0;offset<levies.length;offset+=200){
        report("Saving paid levy records",offset,levies.length);
        const batch=levies.slice(offset,offset+200).map(row=>({...row,pcn_number:keys.get(row.pcn_number)??row.pcn_number}));
        const result=await supabase.rpc("admin_import_roster_levies",{import_rows:batch});
        if(result.error){warnings.push(`Paid levy rows ${offset+1}-${offset+batch.length}: ${result.error.message}`);}
        report("Saving paid levy records",Math.min(offset+200,levies.length),levies.length);
      }
      for(let offset=0;offset<preview.issues.length;offset+=200){
        report("Saving follow-up notes",offset,preview.issues.length);
        const result=await supabase.rpc("admin_record_member_registry_import_exceptions",{source_file:sourceFile||"uploaded-roster",exception_rows:preview.issues.slice(offset,offset+200)});
        if(result.error)warnings.push(`Follow-up notes could not be saved: ${result.error.message}`);
      }
      report(warnings.length?"Member records saved - additional steps need attention":"Member import complete",total,total,warnings.length>0);
      setNotice(`${inserted} records imported; ${duplicates} duplicate records skipped. Missing details remain blank. Sign-in accounts can be prepared below.`);
      if(warnings.length)setError(`Member records are saved. These additional steps need attention: ${warnings.join(" / ")}`);
      await loadExceptions().catch(()=>{});setSheet(null);router.refresh();
    }catch(cause){
      report("Import stopped - saved records are retained",processed,total,true);
      setError(`${inserted} records saved; ${duplicates} duplicates skipped; ${total-processed} records not confirmed saved. ${cause instanceof Error?cause.message:"Import failed."} Retry this file safely; identical saved records will be skipped.`);
    }finally{setBusy(false);}
  }
  async function prepareAccounts(){
    setBusy(true);setError("");let done=0,created=0,existing=0,missing=0,failed=0;
    try{
      for(let offset=0;offset<accountRows.length;offset+=10){
        setProgress({stage:"Preparing sign-in accounts",done,total:accountRows.length,inserted:0,duplicates:0,failed:false});
        const response=await fetch("/api/admin/members/import",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({phase:"accounts",rows:accountRows.slice(offset,offset+10)}),signal:AbortSignal.timeout(60000)});
        const result=await response.json();if(!response.ok)throw new Error(result.error??"Account preparation stopped.");
        created+=result.accounts.created;existing+=result.accounts.existing;missing+=result.accounts.needsEmail;failed+=result.accounts.failed;done+=Math.min(10,accountRows.length-offset);
        setNotice(`Accounts: ${created} created; ${existing} already exist; ${missing} need a usable unique email; ${failed} need a retry. Member records remain saved.`);
      }
      setProgress({stage:"Account preparation complete",done,total:accountRows.length,inserted:0,duplicates:0,failed:false});
    }catch(cause){setError(`${done} of ${accountRows.length} accounts checked. ${cause instanceof Error?cause.message:"Account preparation stopped."} Imported member data remains saved.`);setProgress({stage:"Account preparation stopped",done,total:accountRows.length,inserted:0,duplicates:0,failed:true});}
    finally{setBusy(false);}
  }

  async function downloadReport() {
    const all: StoredIssue[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error: pageError } = await createSupabaseBrowserClient().rpc("admin_member_registry_import_exception_queue", { page_size: 100, page_offset: offset });
      if (pageError) return setError("Could not build the full error report.");
      all.push(...((data ?? []) as StoredIssue[]));
      if ((data ?? []).length < 100) break;
    }
    const cell = (value: unknown) => { let text = String(value ?? ""); if (/^\s*[=+\-@]/.test(text)) text = "'" + text; return `"${text.replaceAll('"', '""')}"`; };
    const lines = all.map(item => [item.source_file, item.row_number, item.reason, JSON.stringify(item.raw_record)].map(cell).join(","));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([["file,row,reason,record", ...lines].join("\n")], { type: "text/csv;charset=utf-8" }));
    link.download = "import-errors.csv"; link.click(); URL.revokeObjectURL(link.href);
  }

  async function loadExceptions() {
    const { data, error: queueError } = await createSupabaseBrowserClient().rpc("admin_member_registry_import_exception_queue", { page_size: 100, page_offset: 0 });
    if (queueError) throw queueError;
    setExceptions((data ?? []) as StoredIssue[]);
  }
  async function resolveException(id: string) {
    setError("");
    const note = window.prompt("Resolution note for the audit trail:", "Reviewed by Exco");
    if (note === null) return;
    const { error: resolveError } = await createSupabaseBrowserClient().rpc("admin_resolve_member_registry_import_exception", { target_id:id, note });
    if (resolveError) { setError("Could not resolve this import exception."); return; }
    try { await loadExceptions(); } catch { setError("The issue was resolved, but the queue could not refresh."); }
  }
  useEffect(() => { void loadExceptions().catch(() => {}); }, []);

  return <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><div className="flex items-start gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#edf5ec] text-[#126b4a]"><FileUp size={20} /></span><div><h2 className="text-lg font-extrabold">2026 paid-dues roster</h2><p className="mt-1 text-sm leading-6 text-[#68756e]">Import the approved ACPN Lagos dues list. Member records save first. Prepare sign-in accounts separately after import. Members must verify their roster email and choose a password before using it. Existing account passwords are kept.</p></div></div>
    <label className="mt-5 block text-sm font-semibold">Excel or CSV roster<input type="file" accept=".xlsx,.csv" disabled={busy} onChange={event => void readFile(event.target.files?.[0])} className="mt-2 block w-full rounded-xl border border-[#dfe6df] p-3 text-sm file:mr-4 file:rounded-full file:border-0 file:bg-[#edf5ed] file:px-4 file:py-2 file:font-semibold file:text-[#126b4a]" /></label>
    {progress&&<section aria-label="Import progress" role="status" className={`mt-5 rounded-xl border p-4 ${progress.failed?'border-[#efb5ad] bg-[#fff1f0]':'border-[#dfe6df] bg-[#f0f6ee]'}`}><p className="font-bold">{progress.stage}</p><progress aria-label={progress.stage} max={Math.max(1,progress.total)} value={progress.done} className="mt-3 h-4 w-full accent-[#126b4a]"/><p className="mt-2 text-sm">{progress.done} of {progress.total} processed ({progress.total?Math.round(progress.done/progress.total*100):0}%)</p><p className="mt-1 text-sm">{progress.inserted} saved; {progress.duplicates} duplicates skipped.</p>{error&&<p role="alert" className="mt-3 text-sm text-[#9f422e]">{error}</p>}</section>}
    {!sheet&&accountRows.length>0&&<button type="button" disabled={busy} onClick={()=>void prepareAccounts()} className="mt-4 rounded-full border border-[#126b4a] px-5 py-3 text-sm font-bold text-[#126b4a] disabled:opacity-50">Prepare sign-in accounts ({accountRows.length})</button>}
    <label className="mt-5 flex items-start gap-3 rounded-xl bg-[#edf5ec] p-4 text-sm"><input type="checkbox" checked={confirmedPaid2026} disabled={busy} onChange={event=>setConfirmedPaid2026(event.target.checked)} className="mt-1"/><span>Confirmed 2026 paid-members list: mark membership / State dues, National dues and Building levy as paid. Zonal dues remain outstanding. This does not mark 2027 as paid.</span></label>
    {sheet && <><div className="mt-5 grid gap-3 sm:grid-cols-2">{fields.map(([key, label]) => <label key={key} className="text-sm font-semibold">{label}<select disabled={busy} value={mapping[key]} onChange={event => setMapping(current => ({ ...current, [key]: Number(event.target.value) }))} className="mt-2 w-full rounded-xl border border-[#dfe6df] bg-white p-3 font-normal"><option value={-1}>Select column (optional)</option>{sheet.headers.map((header, index) => <option key={index} value={index}>{header}</option>)}</select></label>)}</div>
      <div className="mt-5 rounded-xl bg-[#f7f8f4] p-4 text-sm"><p className="mb-2">{preview.records.filter(row=>row.zone.trim()).length} members with zones; {preview.records.filter(row=>row.premise_name.trim()).length} members with pharmacy names.</p>{(mapping.zone<0||mapping.premise_name<0)&&<p role="alert" className="mb-3 rounded-xl bg-[#fff1f0] p-3 text-[#ac332b]">Select the Zone and Pharmacy name columns above to include those details. Missing columns will leave those fields blank.</p>}<p className="font-semibold">{sheet.rows.length} source rows; {preview.records.length} records to import; {preview.duplicates} exact duplicates skipped; {preview.issues.length} follow-up notes</p><p className="mt-1 text-xs leading-5 text-[#68756e]">Rows with missing details are imported with blank fields. Records are compared across all mapped fields; sharing one value does not make two rows duplicates.</p>{preview.issues.slice(0, 4).map(item => <p key={item.row_number} className="mt-2 text-xs text-[#9f422e]">Row {item.row_number}: {item.reason}</p>)}</div>
      <button type="button" onClick={() => void importRows()} disabled={busy || (!preview.records.length || fields.every(([key])=>mapping[key]<0))} className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy && <LoaderCircle className="animate-spin" size={16} />}Import rows and save exceptions</button></>}
    {exceptions.length>0&&<div className="mt-7 border-t border-[#e4e9e1] pt-5"><h3 className="font-extrabold">Rows needing follow-up <span className="text-sm font-normal text-[#68756e]">({exceptions.length} shown)</span></h3><button type="button" onClick={() => void downloadReport()} className="mt-2 text-sm font-bold underline">Download error report</button><div className="mt-3 space-y-3">{exceptions.map(issue=><article key={issue.id} className="rounded-xl border border-[#e4e9e1] p-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold">{issue.source_file} · row {issue.row_number}</p><p className="mt-1 text-sm text-[#9f422e]">{issue.reason}</p><p className="mt-1 break-words text-xs text-[#68756e]">{Object.entries(issue.raw_record??{}).map(([key,value])=>`${key}: ${value}`).join(" · ")}</p></div><button type="button" onClick={()=>void resolveException(issue.id)} className="rounded-full border border-[#dfe6df] px-3 py-1.5 text-xs font-bold text-[#126b4a]">Resolve</button></div></article>)}</div></div>}
    {notice && <p role="status" className="mt-4 text-sm font-semibold text-[#126b4a]">{notice}</p>}{error && !progress && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm leading-6 text-[#9f422e]">{error}</p>}
  </section>;
}



