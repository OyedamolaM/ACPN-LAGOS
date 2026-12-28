"use client";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Entry = { full_name: string; zone: string; premise_name: string; address: string; pcn: string; phone: string; email: string };

export function MembersDirectory() {
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Entry[]>([]);
  const [message, setMessage] = useState("Loading…");
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      const { data, error } = await createSupabaseBrowserClient().rpc("member_directory", { term, page_offset: page * 50 });
      if (stale) return;
      setRows(error ? [] : (data as Entry[]));
      setMessage(error ? error.message : data.length ? "" : "No members found.");
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [term, page]);
  return <main className="mx-auto max-w-4xl px-4 py-8">
    <h1 className="text-3xl font-extrabold">Membership directory</h1>
    <input aria-label="Search the directory" placeholder="Search pharmacy, address, zone or name" value={term} onChange={event => { setTerm(event.target.value); setPage(0); }} className="mt-4 w-full rounded-xl border p-3" />
    {message && <p role="status" className="mt-4 text-sm">{message}</p>}
    {rows.map((row, index) => <div key={index} className="border-b border-[#eef0ec] py-3 text-sm">
      <strong>{row.premise_name || "Pharmacy not named"}</strong>
      <p>{[row.full_name, row.zone].filter(Boolean).join(" · ")}</p>
      {row.address ? <p>{row.address} · <a className="font-bold underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${row.premise_name}, ${row.address}, Lagos`)}`}>Open map</a></p> : <p className="text-[#68756e]">Address not added yet</p>}
      <p className="text-[#68756e]">{[row.pcn && `PCN ${row.pcn}`, row.phone, row.email].filter(Boolean).join(" · ")}</p>
    </div>)}
    <div className="mt-4 flex gap-4 text-sm font-bold">
      {page > 0 && <button type="button" onClick={() => setPage(page - 1)}>Previous</button>}
      {rows.length === 50 && <button type="button" onClick={() => setPage(page + 1)}>Next</button>}
    </div>
  </main>;
}
