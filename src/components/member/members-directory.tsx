"use client";
import { useCallback, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { DirectoryDetails } from "@/components/ui/directory-details";
import { useDirectoryPage } from "@/components/ui/use-directory-page";

type Entry = { full_name: string; zone: string; premise_name: string; address: string; pcn: string; phone: string; email: string };
const pageSize = 50;
export function MembersDirectory() {
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Entry | null>(null);
  const fetchPage = useCallback(async () => {
    const client = createSupabaseBrowserClient();
    const result = await client.rpc("member_directory", { term: term.trim(), page_offset: page * pageSize });
    if (result.error) throw result.error;
    const rows = (result.data ?? []) as Entry[];
    let hasMore = false;
    if (rows.length === pageSize) {
      const next = await client.rpc("member_directory", {term: term.trim(), page_offset: (page + 1) * pageSize}).range(0, 0);
      if (next.error) throw next.error;
      hasMore = Boolean(next.data?.length);
    }
    return {rows, hasMore};
  }, [term, page]);
  const {rows, hasMore, busy, error} = useDirectoryPage(fetchPage, "The directory could not be loaded. Try again.");
  return <main className="mx-auto max-w-5xl px-4 py-8">
    <h1 className="text-3xl font-extrabold">Membership directory</h1>
    <label className="mt-5 block text-sm font-semibold">Find a member<input placeholder="Search pharmacy, address, zone or name" value={term} onChange={event => { setTerm(event.target.value); setPage(0); }} className="mt-2 w-full rounded-xl border bg-white p-3 font-normal" /></label>
    {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff1f0] p-4 text-sm text-[#ac332b]">{error}</p>}
    <p role="status" className="mt-4 text-sm text-[#68756e]">{busy ? "Searching..." : rows.length ? `Page ${page+1} - Showing ${page*pageSize+1}-${page*pageSize+rows.length}` : error ? "" : "No members found."}</p>
    <div aria-busy={busy} className="mt-4 grid gap-3 sm:grid-cols-2">{rows.map((row, index) => <button type="button" key={`${row.pcn}:${row.full_name}:${row.premise_name}:${index}`} onClick={() => setSelected(row)} className="min-w-0 rounded-2xl border border-[#e4e9e1] bg-white p-5 text-left hover:border-[#126b4a] focus-visible:outline-2 focus-visible:outline-[#126b4a]">
      <h2 className="break-words font-bold">{row.full_name}</h2><p className="mt-2 break-words text-sm">{row.premise_name || "Pharmacy not named"}</p><p className="mt-2 text-sm text-[#68756e]">{row.zone || "Zone not supplied"}</p><span className="mt-4 inline-block text-sm font-bold text-[#126b4a]">View member details</span>
    </button>)}</div>
    <nav aria-label="Directory pages" className="mt-5 flex items-center justify-between gap-3"><button type="button" disabled={busy || page===0} onClick={() => setPage(value => value-1)} className="rounded-full border px-4 py-2 text-sm font-bold disabled:opacity-40">Previous</button><span className="text-sm">Page {page+1}</span><button type="button" disabled={busy || !hasMore} onClick={() => setPage(value => value+1)} className="rounded-full border px-4 py-2 text-sm font-bold disabled:opacity-40">Next</button></nav>
    {selected && <DirectoryDetails name={selected.full_name} onClose={() => setSelected(null)} fields={[["Pharmacy",selected.premise_name],["Zone",selected.zone],["Pharmacy address",selected.address],...(selected.pcn?[["PCN",selected.pcn] as [string,string]]:[]),...(selected.phone?[["Telephone",selected.phone] as [string,string]]:[]),...(selected.email?[["Email",selected.email] as [string,string]]:[])]}/>}
  </main>;
}
