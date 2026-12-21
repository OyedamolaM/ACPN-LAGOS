"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Programme = {
  id: string; category: "government" | "ngo"; registered: boolean; pharmacy_id: string | null;
  scheme_name: string; programme_name: string; programme_id: string; start_date: string | null;
  end_date: string | null; status: "active" | "inactive" | "completed"; verified: boolean;
  verification_status: "pending" | "verified" | "rejected"; verification_note: string;
};
type Draft = Omit<Programme, "id" | "verified" | "verification_status" | "verification_note">;
type Branch = { id: string; premise_name: string };
const ngoProgrammeOptions = [
  "Malaria programme", "TB programme", "HIV programme",
  "Family Planning / Reproductive Health", "Immunization", "Other NGO programme",
];
const empty: Draft = {
  category: "government", registered: true, pharmacy_id: "", scheme_name: "", programme_name: "",
  programme_id: "", start_date: "", end_date: "", status: "active",
};

export function MemberProgrammes({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Programme[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [draft, setDraft] = useState<Draft>(empty);
  const [selectedProgrammes, setSelectedProgrammes] = useState<string[]>([]);
  const [editing, setEditing] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const sb = createSupabaseBrowserClient();
      const [programmes, pharmacyBranches] = await Promise.all([
        sb.from("member_programme_affiliations").select("id,category,registered,pharmacy_id,scheme_name,programme_name,programme_id,start_date,end_date,status,verified,verification_status,verification_note").order("created_at"),
        sb.from("member_pharmacies").select("id,premise_name").eq("owner_user_id", userId).order("premise_name"),
      ]);
      if (programmes.error) throw programmes.error;
      if (pharmacyBranches.error) throw pharmacyBranches.error;
      setRows((programmes.data ?? []) as Programme[]);
      setBranches((pharmacyBranches.data ?? []) as Branch[]);
    } catch {
      setError("Could not load your scheme and programme records. Confirm the programme migration is applied.");
    } finally { setLoading(false); }
  }, [userId]);
  useEffect(() => { void load(); }, [load]);

  function beginEdit(row: Programme) {
    setEditing(row.id); setSelectedProgrammes([row.programme_name]);
    setDraft({ category: row.category, registered: row.registered, pharmacy_id: row.pharmacy_id ?? "",
      scheme_name: row.scheme_name, programme_name: row.programme_name, programme_id: row.programme_id,
      start_date: row.start_date ?? "", end_date: row.end_date ?? "", status: row.status });
    setError(""); setNotice("");
  }

  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const sb = createSupabaseBrowserClient();
      const values = { ...draft, pharmacy_id: draft.pharmacy_id || null, scheme_name: draft.scheme_name.trim(),
        programme_name: draft.programme_name.trim(), programme_id: draft.programme_id.trim(),
        start_date: draft.start_date || null, end_date: draft.end_date || null };
      if (values.category === "government" && !values.scheme_name) throw new Error("Enter LASHMA or the other government scheme name.");
      if (values.category === "ngo" && values.registered && !values.scheme_name) throw new Error("Enter the NGO / partner name.");
      if (values.category === "ngo" && !values.registered && !values.scheme_name) values.scheme_name = "No NGO / partner programme";
      let result;
      if (editing) {
        if (values.registered && values.category === "ngo" && !values.programme_name) throw new Error("Enter the programme name.");
        result = await sb.from("member_programme_affiliations").update(values).eq("id", editing);
      } else if (values.category === "ngo" && values.registered) {
        if (!selectedProgrammes.length) throw new Error("Select every NGO programme that applies.");
        if (selectedProgrammes.includes("Other NGO programme") && !values.programme_name) throw new Error("Specify the other NGO programme.");
        const records = selectedProgrammes.map(programme => ({ ...values,
          programme_name: programme === "Other NGO programme" ? values.programme_name : programme, user_id: userId }));
        result = await sb.from("member_programme_affiliations").insert(records);
      } else {
        result = await sb.from("member_programme_affiliations").insert({ ...values, user_id: userId });
      }
      if (result.error) throw result.error;
      setDraft(empty); setSelectedProgrammes([]); setEditing("");
      setNotice("Saved. Any change to a verified record returns it to the administrator review queue.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "Could not save this programme record.");
    } finally { setBusy(false); }
  }

  const field = (key: "scheme_name" | "programme_name" | "programme_id", label: string, required = false, placeholder = "") =>
    <label className="block text-xs font-bold">{label}<input required={required} maxLength={150} placeholder={placeholder}
      value={draft[key]} onChange={event => setDraft(value => ({ ...value, [key]: event.target.value }))}
      className="mt-1.5 w-full rounded-xl border border-[#dfe6df] px-3 py-2.5 text-sm font-normal"/></label>;

  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-4xl">
    <Link href="/member" className="text-sm font-bold text-[#126b4a]">← Member home</Link>
    <p className="mt-6 text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">Member profile</p>
    <h1 className="mt-2 text-3xl font-extrabold">Schemes and programmes</h1>
    <p className="mt-2 text-sm leading-6 text-[#68756e]">Record LASHMA and other government schemes, plus each NGO or partner programme that applies. Link a record to a pharmacy or to yourself. ACPN Lagos administrators verify each entry.</p>
    {error && <p role="alert" className="mt-5 rounded-xl bg-[#fff5f1] p-4 text-sm text-[#9f422e]">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl bg-[#f0f6ee] p-4 text-sm text-[#315942]">{notice}</p>}

    <form onSubmit={save} className="mt-5 rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
      <h2 className="font-extrabold">{editing ? "Edit programme record" : "Add a programme record"}</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-bold">Category<select value={draft.category} onChange={event => {
          const category = event.target.value as Draft["category"];
          setDraft(value => ({ ...value, category, programme_name: "" })); setSelectedProgrammes([]);
        }} className="mt-1.5 w-full rounded-xl border border-[#dfe6df] bg-white px-3 py-2.5 text-sm font-normal">
          <option value="government">Government scheme</option><option value="ngo">NGO / partner programme</option>
        </select></label>
        <label className="block text-xs font-bold">Registered / participating?<select value={draft.registered ? "yes" : "no"}
          onChange={event => setDraft(value => ({ ...value, registered: event.target.value === "yes" }))}
          className="mt-1.5 w-full rounded-xl border border-[#dfe6df] bg-white px-3 py-2.5 text-sm font-normal">
          <option value="yes">Yes</option><option value="no">No</option>
        </select></label>
        <label className="block text-xs font-bold">Applies to<select value={draft.pharmacy_id ?? ""} onChange={event => setDraft(value => ({ ...value, pharmacy_id: event.target.value }))}
          className="mt-1.5 w-full rounded-xl border border-[#dfe6df] bg-white px-3 py-2.5 text-sm font-normal">
          <option value="">Member-level (not tied to a pharmacy)</option>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.premise_name}</option>)}
        </select></label>
        {field("scheme_name", draft.category === "government" ? "Government scheme (LASHMA or other)" : "NGO / partner name", draft.category === "government" || draft.registered,
          draft.category === "government" ? "LASHMA or another scheme" : "Partner organization")}
        {draft.category === "ngo" && draft.registered && !editing ? <fieldset className="rounded-xl border border-[#e4e9e1] p-3 sm:col-span-2">
          <legend className="px-1 text-xs font-bold">Programmes (select all that apply)</legend>
          <div className="grid gap-2 sm:grid-cols-2">{ngoProgrammeOptions.map(programme => <label key={programme} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={selectedProgrammes.includes(programme)} onChange={event => setSelectedProgrammes(current => event.target.checked
              ? [...current, programme] : current.filter(value => value !== programme))} className="accent-[#126b4a]"/>{programme}
          </label>)}</div>
        </fieldset> : draft.category === "ngo" && draft.registered
          ? field("programme_name", "Programme name", true)
          : draft.category === "government" && draft.registered
            ? field("programme_name", "Programme name (if applicable)") : null}
        {draft.category === "ngo" && draft.registered && selectedProgrammes.includes("Other NGO programme") && !editing
          ? field("programme_name", "Specify other NGO programme", true)
          : null}
        {field("programme_id", draft.category === "government" && draft.scheme_name.toLowerCase() === "lashma" ? "LASHMA registration number / ID" : "Programme ID / enrolment number")}
        <label className="block text-xs font-bold">Start date (if known)<input type="date" value={draft.start_date ?? ""} onChange={event => setDraft(value => ({ ...value, start_date: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-[#dfe6df] px-3 py-2.5 text-sm font-normal"/></label>
        <label className="block text-xs font-bold">End date (if known)<input type="date" value={draft.end_date ?? ""} onChange={event => setDraft(value => ({ ...value, end_date: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-[#dfe6df] px-3 py-2.5 text-sm font-normal"/></label>
        <label className="block text-xs font-bold">Programme status<select value={draft.status} onChange={event => setDraft(value => ({ ...value, status: event.target.value as Draft["status"] }))} className="mt-1.5 w-full rounded-xl border border-[#dfe6df] bg-white px-3 py-2.5 text-sm font-normal"><option value="active">Active</option><option value="inactive">Inactive</option><option value="completed">Completed</option></select></label>
      </div>
      <div className="mt-4 flex gap-2"><button disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-[#126b4a] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Save size={15}/>{busy ? "Saving…" : "Save programme"}</button>
        {editing && <button type="button" onClick={() => { setEditing(""); setDraft(empty); setSelectedProgrammes([]); }} className="rounded-full border border-[#dfe6df] px-5 py-2.5 text-sm">Cancel edit</button>}</div>
    </form>

    <section className="mt-5 rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><h2 className="font-extrabold">Your records</h2>
      {loading ? <p className="mt-4 text-sm text-[#68756e]">Loading programme records…</p> : !rows.length
        ? <p className="mt-4 rounded-xl bg-[#f7f8f4] p-4 text-sm text-[#68756e]">No scheme or programme records yet. Add a “No” record where relevant so ACPN Lagos can distinguish it from missing information.</p>
        : <div className="mt-4 space-y-3">{rows.map(row => <article key={row.id} className="rounded-2xl border border-[#e4e9e1] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">{row.scheme_name || "No programme declared"}{row.programme_name ? ` · ${row.programme_name}` : ""}</h3>
            <p className="mt-1 text-xs capitalize text-[#68756e]">{row.category} · {row.registered ? "registered / participating" : "not registered / participating"} · {row.status}</p>
            {row.pharmacy_id && <p className="mt-1 text-xs text-[#68756e]">Pharmacy: {branches.find(branch => branch.id === row.pharmacy_id)?.premise_name ?? "Linked pharmacy"}</p>}
            {row.programme_id && <p className="mt-1 text-xs text-[#68756e]">ID: {row.programme_id}</p>}
            <p className={`mt-2 text-xs font-semibold ${row.verification_status === "verified" ? "text-[#126b4a]" : row.verification_status === "rejected" ? "text-[#9f422e]" : "text-[#87632e]"}`}>{row.verification_status === "verified" ? "Verified by ACPN Lagos" : row.verification_status === "rejected" ? "Verification declined — update and resubmit" : "Awaiting administrator verification"}</p>
            {row.verification_note && <p className="mt-1 text-xs text-[#68756e]">{row.verification_note}</p>}</div>
            <button disabled={busy} onClick={() => beginEdit(row)} className="rounded-full border border-[#dfe6df] px-3 py-1.5 text-xs font-semibold disabled:opacity-40">Edit</button>
          </div></article>)}</div>}
    </section>
  </div></main>;
}
