"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const pages: Record<string, string> = { "Member profile": "/admin/members", "Pharmacy": "/admin/pharmacies", "Staff credential": "/admin/pharmacies", "Superintendent": "/admin/pharmacies", "Bank account": "/admin/pharmacies" };
type Item = { kind: string; label: string; total: number };

export function PendingApprovals() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { void (async () => {
    const { data, error } = await createSupabaseBrowserClient().rpc("admin_pending_approvals");
    if (error) setFailed(true); else setItems(data as Item[]);
  })(); }, []);
  const totals = Object.entries(Object.fromEntries((items ?? []).map(item => [item.kind, item.total])));
  return <section className="mt-6 rounded-2xl border border-[#e4e9e1] bg-white p-5 text-sm">
    <h2 className="font-extrabold">Pending approvals</h2>
    {failed ? <p role="alert">Could not load approvals.</p> : !items ? <p>Loading…</p> : !items.length && <p>Nothing is waiting.</p>}
    <div className="mt-3 flex flex-wrap gap-3">{totals.map(([kind, total]) => <p key={kind} className="rounded-xl bg-[#f7f8f4] px-4 py-3"><strong className="block text-xl">{total}</strong>{kind}</p>)}</div>
    <ul className="mt-3 max-h-72 overflow-y-auto">{items?.map((item, index) => <li key={index} className="flex justify-between gap-3 border-t py-2"><span>{item.kind}: {item.label}</span><Link href={pages[item.kind]} className="font-bold underline">Review</Link></li>)}</ul>
  </section>;
}
