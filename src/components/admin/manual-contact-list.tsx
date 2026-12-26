"use client";

import { useState } from "react";
import { channels, contactSchema, type Channel, type ImportedContact } from "@/lib/messaging/shared";
import { messagingApi } from "./messaging-api";

type DraftContact = { full_name: string; email: string; phone: string; zone: string };
const emptyPerson: DraftContact = { full_name: "", email: "", phone: "", zone: "" };
const fieldClass = "mt-1 block w-full rounded-xl border border-[#dfe6df] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#126b4a]";

export function ManualContactList({ onSaved }: { onSaved: () => void }) {
  const [name, setName] = useState("");
  const [people, setPeople] = useState<DraftContact[]>([{ ...emptyPerson }]);
  const [eligible, setEligible] = useState<Channel[]>(["email", "sms"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault(); setError("");
    const parsedPeople: ImportedContact[] = [];
    for (const [index, person] of people.entries()) {
      const parsed = contactSchema.safeParse(person);
      if (!parsed.success) { setError(`Person ${index + 1}: ${parsed.error.issues[0].message}`); return; }
      parsedPeople.push(parsed.data);
    }
    if (!eligible.length) { setError("Choose at least one contact method."); return; }
    setBusy(true);
    try {
      const list = await messagingApi("/lists", { name, kind: "manual", source_file: "" });
      await messagingApi("/import", { list_id: list.id, contacts: parsedPeople, channels: eligible, consent_source: "Added manually by an administrator" });
      onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save this list."); }
    finally { setBusy(false); }
  }
  function update(index: number, key: keyof DraftContact, value: string) {
    setPeople(current => current.map((person, row) => row === index ? { ...person, [key]: value } : person));
  }
  return <form onSubmit={event => void save(event)} className="space-y-5">
    <label className="block text-sm font-semibold">Group name<input required maxLength={120} value={name} onChange={event => setName(event.target.value)} className={fieldClass} placeholder="For example, pharmacy owners"/></label>
    <div className="space-y-4">{people.map((person, index) => <fieldset key={index} className="rounded-2xl border border-[#e4e9e1] p-4"><div className="mb-3 flex items-center justify-between"><legend className="text-sm font-bold">Person {index + 1}</legend>{people.length > 1 && <button type="button" onClick={() => setPeople(current => current.filter((_, row) => row !== index))} className="text-xs text-[#9f422e] underline">Remove</button>}</div><div className="grid gap-3 sm:grid-cols-2">{(["full_name", "email", "phone", "zone"] as const).map(key => <label key={key} className="text-xs font-semibold capitalize">{key === "full_name" ? "Full name" : key}<input required={key === "full_name"} type={key === "email" ? "email" : "text"} value={person[key]} onChange={event => update(index, key, event.target.value)} className={fieldClass}/></label>)}</div></fieldset>)}</div>
    <button type="button" disabled={people.length >= 500} onClick={() => setPeople(current => [...current, { ...emptyPerson }])} className="rounded-full border border-[#dfe6df] px-4 py-2.5 text-sm font-semibold">Add another person</button>
    <fieldset><legend className="text-sm font-semibold">They agreed to receive</legend><div className="mt-2 flex flex-wrap gap-4">{channels.map(channel => <label key={channel} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={eligible.includes(channel)} onChange={event => setEligible(current => event.target.checked ? [...current, channel] : current.filter(value => value !== channel))}/>{channel === "whatsapp" ? "WhatsApp" : channel === "sms" ? "SMS" : "Email"}</label>)}</div></fieldset>
    {error && <p role="alert" className="rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}
    <button disabled={busy || !name.trim()} className="rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-40">{busy ? "Saving…" : "Save group"}</button>
  </form>;
}
