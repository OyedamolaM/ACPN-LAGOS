"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";

type Payload = {
  total: number;
  sentiment: Record<string, number>;
  issues: { theme: string; frequency: number; average_severity: number; average_impact: number; example_summary: string }[];
};

export function AiFeedbackPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/responses");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load AI feedback.");
      setData(result);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load AI feedback.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function analyze() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/analyze", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Analysis failed.");
      setMessage(result.analyzed ? `${result.analyzed} responses analysed. ${result.summary ?? ""}` : result.summary ?? "Analysis saved.");
      await load();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Analysis failed.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-7 sm:px-8"><div className="mx-auto max-w-5xl">
    <Link href="/admin" className="text-sm font-semibold text-[#126b4a]">← Feedback overview</Link>
    <header className="mt-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos · CEC 2027</p><h1 className="mt-1 text-3xl font-extrabold">AI feedback</h1><p className="mt-2 text-sm text-[#68756e]">View common themes and sentiment from submitted responses.</p></header>
    {error && <p role="alert" className="mt-6 rounded-xl border border-[#f0d1c7] bg-white p-4 text-sm text-[#9f422e]">{error}</p>}
    <section className="mt-6 rounded-3xl border border-[#e4e9e1] bg-white p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Feedback themes</h2><p className="mt-1 text-xs text-[#849087]">AI summaries use responses to identify sentiment and recurring issues.</p></div><button disabled={busy || !data?.total} onClick={() => void analyze()} className="flex items-center gap-2 rounded-lg bg-[#126b4a] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0b4933] disabled:opacity-50"><Sparkles size={15}/>{busy ? "Analysing…" : "Analyse feedback"}</button></div>
      {message && <p role="status" className="mt-4 rounded-xl bg-[#f0f6ee] p-3 text-sm leading-6 text-[#315942]">{message}</p>}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">{["positive", "negative", "neutral", "mixed"].map(label => <div key={label} className="rounded-xl bg-[#f7f8f4] p-4 text-center"><span className="block text-2xl font-extrabold">{data?.sentiment[label] ?? "—"}</span><span className="text-xs capitalize text-[#748078]">{label}</span></div>)}</div>
      <div className="mt-6 border-t border-[#eef0ec] pt-5"><h3 className="font-bold">Recurring issues</h3>{data?.issues.length ? <div className="mt-3 space-y-3">{data.issues.map(issue => <article key={issue.theme} className="rounded-xl bg-[#f8faf7] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold capitalize">{issue.theme}</span><span className="text-xs text-[#68756e]">{issue.frequency} mentions · severity {issue.average_severity}/5 · impact {issue.average_impact}/5</span></div><p className="mt-2 text-sm leading-6 text-[#68756e]">{issue.example_summary}</p></article>)}</div> : <p className="mt-2 text-sm text-[#849087]">{data ? "No analysed themes yet." : "Loading feedback…"}</p>}</div>
    </section>
  </div></main>;
}
