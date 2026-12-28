"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, LoaderCircle } from "lucide-react";
import { normalizePhone } from "@/lib/messaging/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Sheet = { headers: string[]; rows: string[][] };
type RosterRecord = { pcn_number: string; full_name: string; email: string; phone: string; zone: string; premise_name: string };
type ImportIssue = { row_number: number; reason: string; raw_record: Record<string, string> };
type StoredIssue = { id: string; source_file: string; row_number: number; reason: string; raw_record: Record<string, string>; created_at: string };
type Field = keyof RosterRecord;
const fields: [Field, string][] = [["pcn_number", "PCN number"], ["full_name", "Member name"], ["email", "Email"], ["phone", "Telephone"], ["zone", "Zone"], ["premise_name", "Pharmacy name"]];
const aliases: Record<Field, string[]> = { pcn_number: ["pcn", "pcnno", "pcnnumber", "pcnregistrationnumber"], full_name: ["name", "fullname", "membername", "superintendentpharmacist"], email: ["email", "emailaddress"], phone: ["telephone", "phone", "phonenumber", "mobile"], zone: ["zone"], premise_name: ["pharmacyname", "premisename", "premises"] };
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
  const preview = useMemo(() => {
    const records: RosterRecord[] = [], issues: ImportIssue[] = [], seen = new Set<string>();
    sheet?.rows.forEach((cells, index) => {
      const record = Object.fromEntries(fields.map(([key]) => [key, cells[mapping[key]] ?? ""])) as RosterRecord;
      record.pcn_number = record.pcn_number.trim().replace(/\s/g, "").toUpperCase(); record.full_name = record.full_name.trim(); record.email = record.email.trim().toLowerCase(); record.phone = normalizePhone(record.phone); record.zone = record.zone.trim(); record.premise_name = record.premise_name.trim();
      const raw_record = Object.fromEntries((sheet?.headers ?? []).map((header, column) => [header.slice(0,100), (cells[column] ?? "").slice(0,1000)]));
      if (!record.pcn_number || !record.full_name || record.pcn_number.length > 40 || record.full_name.length > 250) { issues.push({row_number:index+2,reason:"PCN number or member name is missing or too long.",raw_record}); return; }
      const key = record.pcn_number.toLowerCase(); if (seen.has(key)) { issues.push({row_number:index+2,reason:"Duplicate PCN row in this file; the first row was kept.",raw_record}); return; }
      if (record.email && (record.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email))) { issues.push({row_number:index+2,reason:"Invalid or overlong email was skipped.",raw_record}); return; }
      if (record.phone.length > 30 || record.zone.length > 120 || record.premise_name.length > 200) { issues.push({row_number:index+2,reason:"Phone, zone or pharmacy name exceeds the allowed length.",raw_record}); return; }
      seen.add(key); records.push(record);
    });
    return { records, issues };
  }, [sheet, mapping]);

  async function readFile(file?: File) {
    if (!file) return; setBusy(true); setError(""); setNotice(""); setSheet(null);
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
    setBusy(true); setError(""); setNotice(""); let count = 0; const accounts = { created: 0, existing: 0, needsEmail: 0, failed: 0 };
    try {
      const supabase = createSupabaseBrowserClient();
      for (let offset = 0; offset < preview.issues.length; offset += 500) {
        const { error: issueError } = await supabase.rpc("admin_record_member_registry_import_exceptions", { source_file: sourceFile || "uploaded-roster", exception_rows: preview.issues.slice(offset, offset + 500) });
        if (issueError) {
          const missing = ["PGRST202", "PGRST205", "42883", "42P01"].includes(issueError.code);
          const ambiguous = issueError.code === "42702";
          throw new Error(missing
            ? "The import follow-up queue is missing. Apply pending member registry import migrations, then retry."
            : ambiguous
              ? "The import follow-up function has an ambiguous column reference. Apply the roster import exception fix migration, then retry."
              : issueError.message || "Could not save rows needing follow-up.");
        }
      }
      for (let offset = 0; offset < preview.records.length; offset += 50) { const response = await fetch("/api/admin/members/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: preview.records.slice(offset, offset + 50) }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Roster import failed."); count += result.imported ?? 0; for (const key of Object.keys(accounts) as (keyof typeof accounts)[]) accounts[key] += result.accounts?.[key] ?? 0; setNotice(`Imported or updated ${count} roster records…`); }
      await loadExceptions(); setNotice(`${count} roster records imported or updated; ${accounts.created} unactivated accounts created; ${accounts.existing} accounts already existed. ${accounts.needsEmail} records need a unique working email; ${accounts.failed} account creations need retry (activation will retry automatically). ${preview.issues.length} rows saved for administrator follow-up. No activation emails were sent during import.`); setSheet(null); router.refresh();
    } catch (cause) { setError(`${count} records saved so far. ${cause instanceof Error ? cause.message : "Import failed."} You can safely upload the file again.`); router.refresh(); } finally { setBusy(false); }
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

  return <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><div className="flex items-start gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#edf5ec] text-[#126b4a]"><FileUp size={20} /></span><div><h2 className="text-lg font-extrabold">2026 paid-dues roster</h2><p className="mt-1 text-sm leading-6 text-[#68756e]">Import the approved ACPN Lagos dues list. A unique working email creates an unactivated login. Members must verify their roster email and choose a password before using it. Existing account passwords are kept.</p></div></div>
    <label className="mt-5 block text-sm font-semibold">Excel or CSV roster<input type="file" accept=".xlsx,.csv" disabled={busy} onChange={event => void readFile(event.target.files?.[0])} className="mt-2 block w-full rounded-xl border border-[#dfe6df] p-3 text-sm file:mr-4 file:rounded-full file:border-0 file:bg-[#edf5ed] file:px-4 file:py-2 file:font-semibold file:text-[#126b4a]" /></label>
    {sheet && <><div className="mt-5 grid gap-3 sm:grid-cols-2">{fields.map(([key, label]) => <label key={key} className="text-sm font-semibold">{label}{["pcn_number", "full_name"].includes(key) && <span className="ml-1 text-[#c75238]">*</span>}<select disabled={busy} value={mapping[key]} onChange={event => setMapping(current => ({ ...current, [key]: Number(event.target.value) }))} className="mt-2 w-full rounded-xl border border-[#dfe6df] bg-white p-3 font-normal"><option value={-1}>Select column{["pcn_number", "full_name"].includes(key) ? " (required)" : " (optional)"}</option>{sheet.headers.map((header, index) => <option key={index} value={index}>{header}</option>)}</select></label>)}</div>
      <div className="mt-5 rounded-xl bg-[#f7f8f4] p-4 text-sm"><p className="font-semibold">{preview.records.length} valid unique PCNs · {preview.issues.length} duplicate, incomplete or invalid rows</p><p className="mt-1 text-xs leading-5 text-[#68756e]">Invalid rows and duplicate PCNs will be saved to the administrator follow-up queue. The source workbook itself is not saved; only affected row values are stored for review.</p>{preview.issues.slice(0, 4).map(item => <p key={item.row_number} className="mt-2 text-xs text-[#9f422e]">Row {item.row_number}: {item.reason}</p>)}</div>
      <button type="button" onClick={() => void importRows()} disabled={busy || (!preview.records.length && !preview.issues.length) || mapping.pcn_number < 0 || mapping.full_name < 0} className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy && <LoaderCircle className="animate-spin" size={16} />}Import rows and save exceptions</button></>}
    {exceptions.length>0&&<div className="mt-7 border-t border-[#e4e9e1] pt-5"><h3 className="font-extrabold">Rows needing follow-up <span className="text-sm font-normal text-[#68756e]">({exceptions.length} shown)</span></h3><div className="mt-3 space-y-3">{exceptions.map(issue=><article key={issue.id} className="rounded-xl border border-[#e4e9e1] p-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold">{issue.source_file} · row {issue.row_number}</p><p className="mt-1 text-sm text-[#9f422e]">{issue.reason}</p><p className="mt-1 break-words text-xs text-[#68756e]">{Object.entries(issue.raw_record??{}).map(([key,value])=>`${key}: ${value}`).join(" · ")}</p></div><button type="button" onClick={()=>void resolveException(issue.id)} className="rounded-full border border-[#dfe6df] px-3 py-1.5 text-xs font-bold text-[#126b4a]">Resolve</button></div></article>)}</div></div>}
    {notice && <p role="status" className="mt-4 text-sm font-semibold text-[#126b4a]">{notice}</p>}{error && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm leading-6 text-[#9f422e]">{error}</p>}
  </section>;
}



