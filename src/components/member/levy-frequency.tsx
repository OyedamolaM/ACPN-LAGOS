"use client";
import { useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Levy = { id: string; name: string; zone: string; membership_year: number; frequency: string };

export function LevyFrequency() {
  const [rows, setRows] = useState<Levy[]>([]);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await createSupabaseBrowserClient().from("member_dues_levies").select("id,name,zone,membership_year,frequency").eq("scope", "zonal").eq("active", true).order("membership_year", { ascending: false });
    if (error) setMessage("Could not load levies."); else setRows(data as Levy[]);
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  async function change(id: string, value: string) {
    const { error } = await createSupabaseBrowserClient().rpc("set_levy_frequency", { target: id, value });
    setMessage(error ? error.message : "Saved."); await load();
  }
  return <section className="mx-auto my-6 max-w-5xl rounded-2xl border border-[#e4e9e1] bg-white p-5 text-sm">
    <h2 className="font-extrabold">How often each zonal levy is charged</h2>
    <p className="mt-1">Add the levy first, then set it here.</p>
    {rows.map(row => <label key={row.id} className="mt-2 flex flex-wrap justify-between gap-2">{row.name} · {row.zone} · {row.membership_year}
      <select value={row.frequency} onChange={event => void change(row.id, event.target.value)} className="rounded border p-1"><option value="yearly">Yearly</option><option value="monthly">Monthly</option><option value="once">Once</option></select></label>)}
    {message && <p role="status" className="mt-2">{message}</p>}
  </section>;
}
