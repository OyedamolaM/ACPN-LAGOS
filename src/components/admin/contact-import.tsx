"use client";

import { useMemo, useState } from "react";
import { channels, contactSchema, type Channel, type ImportedContact } from "@/lib/messaging/shared";
import { messagingApi } from "./messaging-api";

type Sheet = { headers: string[]; rows: string[][] };
type Field = "full_name" | "email" | "phone" | "zone";
const fields: [Field, string][] = [["full_name", "Full name"], ["email", "Email"], ["phone", "Phone"], ["zone", "Zone"]];
const aliases: Record<Field, string[]> = { full_name: ["fullname", "name", "membername", "superintendentpharmacist"], email: ["email", "emailaddress"], phone: ["phone", "phonenumber", "mobile", "telephone", "gsm"], zone: ["zone", "chapter"] };

function repairCommonEmailTypos(value: string) {
  let email = value.trim().replace(/\s+/g, "").toLowerCase();
  email = email.replace(/@([^@.]+)con$/, "@$1.com");
  email = email.replace(/@([^@.]+)com$/, "@$1.com");
  if (!email.includes("@")) {
    const knownDomain = email.match(/(?:gmail\.com|yahoo\.com|outlook\.com|hotmail\.com|googlemail\.com)$/)?.[0];
    if (knownDomain) email = `${email.slice(0, -knownDomain.length)}@${knownDomain}`;
  }
  return email;
}

export function ContactImport({ onImported }: { onImported: () => void }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<Record<Field, number>>({ full_name: -1, email: -1, phone: -1, zone: -1 });
  const [eligible, setEligible] = useState<Channel[]>([]);
  const [source, setSource] = useState("");
  const [fileName, setFileName] = useState("");
  const [listName, setListName] = useState("");
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const preview = useMemo(() => {
    const valid: ImportedContact[] = [];
    const errors: string[] = [];
    const seen = new Set<string>();
    let duplicates = 0;
    let ignoredPhones = 0;
    let ignoredEmails = 0;
    let repairedEmails = 0;
    let extraPhones = 0;
    sheet?.rows.forEach((row, index) => {
      if (row.every(value => !value.trim())) return;
      const record = Object.fromEntries(fields.map(([field]) => [field, row[mapping[field]] || ""]));
      const repairedEmail = repairCommonEmailTypos(record.email);
      const email = contactSchema.shape.email.safeParse(repairedEmail);
      const phoneParts = record.phone.split(/[\/;,]+/).map(value => value.trim()).filter(Boolean);
      const phoneResults = phoneParts.map(value => contactSchema.shape.phone.safeParse(value));
      const validPhones = phoneResults.flatMap(result => result.success ? [result.data] : []);
      const invalidPhoneCount = phoneResults.filter(result => !result.success).length;
      if (!email.success && validPhones.length === 0) {
        const detail = invalidPhoneCount > 0
          ? "Email and phone are invalid"
          : email.error.issues[0].message;
        errors.push(`Row ${index + 2}: ${detail}`);
        return;
      }
      const phones = validPhones.length ? validPhones : [""];
      let rowImported = false;
      for (const [phoneIndex, phone] of phones.entries()) {
        const parsed = contactSchema.safeParse({
          ...record,
          email: phoneIndex === 0 && email.success ? email.data : "",
          phone,
        });
        if (!parsed.success) {
          errors.push(`Row ${index + 2}: ${parsed.error.issues[0].message}`);
          continue;
        }
        const key = parsed.data.email || parsed.data.phone;
        if (seen.has(key)) { duplicates++; continue; }
        seen.add(key); valid.push(parsed.data);
        rowImported = true;
        if (phoneIndex > 0) extraPhones++;
      }
      if (rowImported) {
        if (!email.success && record.email.trim()) ignoredEmails++;
        if (email.success && repairedEmail !== record.email.trim().toLowerCase()) repairedEmails++;
        ignoredPhones += invalidPhoneCount;
      }
    });
    return { valid, errors, duplicates, ignoredPhones, ignoredEmails, repairedEmails, extraPhones };
  }, [sheet, mapping]);

  async function read(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError(""); setNotice(""); setSheet(null); setSkipInvalid(false);
    try {
      setFileName(file.name);
      setListName(file.name.replace(/\.[^.]+$/, "").slice(0, 120));
      const form = new FormData(); form.set("file", file);
      const parsed = await messagingApi("/excel", form) as Sheet;
      setSheet(parsed);
      setMapping(Object.fromEntries(fields.map(([key]) => [key, parsed.headers.findIndex(header => aliases[key].includes(header.toLowerCase().replace(/[^a-z]/g, "")))])) as Record<Field, number>);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not read Excel file."); }
    finally { setBusy(false); }
  }
  async function importContacts() {
    setBusy(true); setError(""); let count = 0;
    try {
      const list = await messagingApi("/lists", { name: listName, kind: "import", source_file: fileName });
      for (let offset = 0; offset < preview.valid.length; offset += 500) {
        const result = await messagingApi("/import", { list_id: list.id, contacts: preview.valid.slice(offset, offset + 500), channels: eligible, consent_source: source });
        count += result.imported; setNotice(`Imported or updated ${count} members…`);
      }
      setNotice(`Imported or updated ${count} members. ${preview.errors.length} invalid rows excluded; ${preview.duplicates} duplicate rows skipped.`);
      setSheet(null); onImported();
    } catch (cause) { setError(`${count} members saved so far. ${cause instanceof Error ? cause.message : "Import failed."} You can safely retry this list.`); onImported(); }
    finally { setBusy(false); }
  }
  return <section className="rounded-3xl border border-[#e4e9e1] bg-white p-6 sm:p-8"><h2 className="text-xl font-bold">Import a list</h2><p className="mt-2 text-sm leading-6 text-[#68756e]">Choose an Excel file, then check the names before saving.</p>
    <a href="/members-template.xlsx" download className="mt-3 inline-block text-sm font-semibold text-[#126b4a] underline">Download Excel template</a>
    <label className="mt-5 block text-sm font-semibold">Excel file<input type="file" accept=".xlsx" disabled={busy} onChange={event => void read(event.target.files?.[0])} className="mt-2 block w-full rounded-xl border border-[#dfe6df] p-3 text-sm file:mr-4 file:rounded-lg file:border-0 file:bg-[#edf5ed] file:px-4 file:py-2 file:text-[#126b4a]"/></label>
    {sheet && <><label className="mt-5 block text-sm font-semibold">List name<input required maxLength={120} disabled={busy} value={listName} onChange={event => setListName(event.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe6df] p-3 font-normal"/></label><div className="mt-5 grid gap-3 sm:grid-cols-2">{fields.map(([field, label]) => <label key={field} className="text-sm font-semibold">{label}<select disabled={busy} value={mapping[field]} onChange={event => setMapping({ ...mapping, [field]: Number(event.target.value) })} className="mt-2 w-full rounded-xl border border-[#dfe6df] bg-white p-3 font-normal"><option value={-1}>Select column{field !== "full_name" ? " (optional)" : ""}</option>{sheet.headers.map((header, index) => <option key={index} value={index}>{header}</option>)}</select></label>)}</div>
      <div className="mt-5 rounded-xl bg-[#f7f8f4] p-4 text-sm"><p>{preview.valid.length} valid · {preview.errors.length} invalid · {preview.duplicates} duplicates</p><p className="mt-2 text-xs text-[#68756e]">Local Nigerian numbers are converted to +234 format.</p>{preview.repairedEmails > 0 && <p className="mt-2 text-xs text-[#68756e]">{preview.repairedEmails} email address{preview.repairedEmails === 1 ? "" : "es"} corrected for spaces or common missing punctuation.</p>}{preview.extraPhones > 0 && <p className="mt-2 text-xs text-[#68756e]">{preview.extraPhones} additional valid phone number{preview.extraPhones === 1 ? "" : "s"} found in rows with more than one number.</p>}{preview.ignoredPhones > 0 && <p className="mt-2 text-xs text-[#68756e]">{preview.ignoredPhones} invalid phone number{preview.ignoredPhones === 1 ? "" : "s"} will be left blank; a valid email or other phone will be kept.</p>}{preview.ignoredEmails > 0 && <p className="mt-2 text-xs text-[#68756e]">{preview.ignoredEmails} invalid email address{preview.ignoredEmails === 1 ? "" : "es"} will be left blank; a valid phone will be kept.</p>}{preview.valid.slice(0, 3).map((contact, index) => <p key={index} className="mt-2 break-all text-xs">{contact.full_name} · {contact.email || contact.phone} · {contact.zone || "No zone"}</p>)}</div>
      {preview.errors.length > 0 && <div className="mt-4 text-sm text-[#9f422e]">{preview.errors.slice(0, 5).map(item => <p key={item}>{item}</p>)}<label className="mt-3 flex items-start gap-2"><input type="checkbox" disabled={busy} checked={skipInvalid} onChange={event => setSkipInvalid(event.target.checked)}/>Import valid rows only; exclude invalid rows</label></div>}
      <fieldset className="mt-5"><legend className="text-sm font-semibold">They agreed to receive</legend><div className="mt-3 flex flex-wrap gap-4">{channels.map(channel => <label key={channel} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={busy} checked={eligible.includes(channel)} onChange={event => setEligible(event.target.checked ? [...eligible, channel] : eligible.filter(item => item !== channel))}/>{channel === "whatsapp" ? "WhatsApp" : channel === "sms" ? "SMS" : "Email"}</label>)}</div></fieldset>
      <label className="mt-4 block text-sm font-semibold">How did they agree?<input disabled={busy} value={source} onChange={event => setSource(event.target.value)} maxLength={300} placeholder="For example, member sign-up form" className="mt-2 w-full rounded-xl border border-[#dfe6df] p-3 font-normal"/></label>
      <button onClick={() => void importContacts()} disabled={busy || !listName.trim() || !preview.valid.length || !eligible.length || source.trim().length < 3 || (preview.errors.length > 0 && !skipInvalid)} className="mt-5 rounded-lg bg-[#126b4a] px-6 py-3 text-sm font-bold text-white disabled:opacity-40">{busy ? "Importing…" : `Import ${preview.valid.length} members`}</button></>}
    {busy && !sheet && <p role="status" className="mt-4 text-sm">Reading workbook…</p>}{notice && <p role="status" className="mt-4 text-sm text-[#126b4a]">{notice}</p>}{error && <p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}
  </section>;
}
