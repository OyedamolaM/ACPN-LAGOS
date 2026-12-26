"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AreaSummary } from "@/components/admin/area-summary";

type Payload = {
  responses: { overall_rating: number }[];
  areas: { area: string; rated: number; poor_or_fair: number; average_rating: number }[];
};

export function ExperienceRatingsPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void fetch("/api/admin/responses").then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load experience ratings.");
      if (active) setData(result);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not load experience ratings.");
    });
    return () => { active = false; };
  }, []);

  const chart = useMemo(() => [1, 2, 3, 4, 5].map(rating => ({
    rating: `${rating} stars`,
    responses: data?.responses.filter(item => item.overall_rating === rating).length ?? 0,
  })), [data]);

  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-7 sm:px-8"><div className="mx-auto max-w-7xl">
    <Link href="/admin" className="text-sm font-semibold text-[#126b4a]">← Feedback overview</Link>
    <header className="mt-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos · CEC 2027</p><h1 className="mt-1 text-3xl font-extrabold">Experience ratings</h1><p className="mt-2 text-sm text-[#68756e]">See how members rated the conference and each event area.</p></header>
    {error && <p role="alert" className="mt-6 rounded-xl border border-[#f0d1c7] bg-white p-4 text-sm text-[#9f422e]">{error}</p>}
    <section className="mt-6 rounded-3xl border border-[#e4e9e1] bg-white p-6"><h2 className="font-bold">Overall score</h2><p className="mt-1 text-xs text-[#849087]">Number of responses for each rating</p><div className="mt-5 h-64">{data?.responses.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{ left: -18, right: 8, top: 6, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0eb"/><XAxis dataKey="rating" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#748078" }}/><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#748078" }}/><Tooltip/><Bar dataKey="responses" fill="#126b4a" radius={[6, 6, 0, 0]}/></BarChart></ResponsiveContainer> : <div className="grid h-full place-items-center text-sm text-[#849087]">{data ? "No responses to chart yet." : "Loading ratings…"}</div>}</div></section>
    <AreaSummary areas={data?.areas ?? []}/>
  </div></main>;
}
