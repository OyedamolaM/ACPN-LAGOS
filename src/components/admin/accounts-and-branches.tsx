"use client";
import { useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { ZoneAccountForm } from "@/components/member/zone-account-form";

type Account = { owner: string; business_name: string; account_name: string; account_last4: string; status: string };
type Branch = { id: string; premise_name: string; premise_address: string };

export function AccountApprovals() {
  const [rows, setRows] = useState<Account[]>([]);
  const [zone, setZone] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await createSupabaseBrowserClient().from("payment_accounts").select("owner,business_name,account_name,account_last4,status").eq("status", "pending");
    if (error) setMessage("Could not load bank accounts."); else setRows(data as Account[]);
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  async function approve(row: Account) {
    if (!confirm(`Approve ${row.account_name} (ending ${row.account_last4}) for ${row.owner}?`)) return;
    const { error } = await createSupabaseBrowserClient().rpc("approve_payment_account", { target: row.owner });
    setMessage(error ? error.message : "Approved."); await load();
  }
  return <section className="mt-7 rounded-2xl border border-[#e4e9e1] bg-white p-5 text-sm">
    <div className="flex justify-between gap-2"><h2 className="font-extrabold">Bank accounts awaiting approval</h2><button type="button" className="underline" onClick={() => void load()}>Refresh</button></div>
    <div className="mt-3 flex flex-wrap gap-2">{(["national", "lagos", "building"] as const).map(owner => <ZoneAccountForm key={owner} owner={owner} />)}</div>
    <form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); setZone(String(new FormData(event.currentTarget).get("zone")).trim()); }}><input name="zone" required aria-label="Zone name" placeholder="Zone name, to change its account" className="rounded-xl border p-2" /><button className="font-bold underline">Choose zone</button></form>
    {zone && <div className="mt-2"><ZoneAccountForm key={zone} zone={zone} /></div>}
    {!rows.length && <p className="mt-2">None.</p>}
    {rows.map(row => <p key={row.owner} className="mt-2 flex flex-wrap justify-between gap-2"><span>{row.owner}: {row.business_name} · {row.account_name} · ****{row.account_last4}</span><button type="button" className="font-bold underline" onClick={() => void approve(row)}>Approve</button></p>)}
    {message && <p role="status" className="mt-2">{message}</p>}
  </section>;
}

export function BranchLinker() {
  const [rows, setRows] = useState<Branch[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await createSupabaseBrowserClient().from("member_pharmacies").select("id,premise_name,premise_address").is("business_id", null).order("premise_name").limit(500);
    if (error) setMessage("Could not load pharmacies."); else setRows(data as Branch[]);
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  async function link() {
    const { error } = await createSupabaseBrowserClient().rpc("admin_link_branches", { branch_ids: picked, business_name: name });
    setMessage(error ? error.message : "Branches linked.");
    if (!error) { setPicked([]); setName(""); await load(); }
  }
  return <details className="my-5 rounded-2xl border border-[#e4e9e1] bg-white p-5 text-sm">
    <summary className="font-extrabold">Link branches to one business</summary>
    <div className="mt-3 max-h-72 overflow-y-auto">{rows.map(row => <label key={row.id} className="block py-1"><input type="checkbox" className="mr-2" checked={picked.includes(row.id)} onChange={event => setPicked(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} />{row.premise_name}, {row.premise_address}</label>)}</div>
    <label className="mt-3 block">Business name<input value={name} onChange={event => setName(event.target.value)} className="mt-1 w-full rounded-xl border p-3" /></label>
    <button type="button" disabled={!picked.length || !name.trim()} onClick={() => void link()} className="mt-3 rounded-full bg-[#126b4a] px-5 py-2.5 font-bold text-white disabled:opacity-50">Link {picked.length} selected</button>
    {message && <p role="status" className="mt-2">{message}</p>}
  </details>;
}
