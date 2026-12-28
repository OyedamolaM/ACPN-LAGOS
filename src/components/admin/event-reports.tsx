"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Download } from "lucide-react";

type MemberIdentity = { full_name: string | null; email: string | null; phone: string | null; premise: string | null; zone: string | null };
type During = MemberIdentity & { id: string; submitted_at: string; overall_rating: number; session_usefulness: string; comment: string; support_needed: string };
type Post = MemberIdentity & { id: string; submitted_at: string; overall_rating: number; would_recommend: boolean; most_valuable: string; improvement_suggestion: string; future_topics: string };
type ReportPage = { during: { responses: During[]; total: number }; post: { responses: Post[]; total: number } };

const csvValue = (input: unknown) => {
  let value = String(input ?? "");
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(value)) value = `'${value}`;
  return `"${value.replaceAll('"', '""')}"`;
};

function downloadCsv(filename: string, columns: string[], rows: unknown[][]) {
  const content = [columns.map(csvValue).join(","), ...rows.map(row => row.map(csvValue).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function EventReports() {
  const [during, setDuring] = useState<During[]>([]);
  const [post, setPost] = useState<Post[]>([]);
  const [totals, setTotals] = useState({ during: 0, post: 0 });
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    fetch("/api/admin/events").then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setDuring(data.during.responses);
      setPost(data.post.responses);
      setTotals({ during: data.during.total, post: data.post.total });
    }).catch(cause => setError(cause instanceof Error ? cause.message : "Could not load survey responses."));
  }, []);

  async function exportAll() {
    setExporting(true);
    setError("");
    try {
      const allDuring: During[] = [];
      const allPost: Post[] = [];
      for (let offset = 0; offset < Math.max(totals.during, totals.post); offset += 500) {
        const response = await fetch(`/api/admin/events?offset=${offset}`);
        const page = await response.json() as ReportPage & { error?: string };
        if (!response.ok) throw new Error(page.error ?? "Could not export survey responses.");
        allDuring.push(...page.during.responses);
        allPost.push(...page.post.responses);
      }
      const columns = ["survey_stage", "submitted_at", "full_name", "email", "phone", "premise", "zone", "overall_rating", "session_usefulness", "would_recommend", "comment", "support_needed", "most_valuable", "improvement_suggestion", "future_topics"];
      const rows = [
        ...allDuring.map(row => ["during", row.submitted_at, row.full_name, row.email, row.phone, row.premise, row.zone, row.overall_rating, row.session_usefulness, "", row.comment, row.support_needed, "", "", ""]),
        ...allPost.map(row => ["post", row.submitted_at, row.full_name, row.email, row.phone, row.premise, row.zone, row.overall_rating, "", row.would_recommend, "", "", row.most_valuable, row.improvement_suggestion, row.future_topics]),
      ];
      downloadCsv("acpn-conference-survey-responses.csv", columns, rows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export survey responses.");
    } finally {
      setExporting(false);
    }
  }

  const average = (items: { overall_rating: number }[]) => items.length ? (items.reduce((sum, item) => sum + item.overall_rating, 0) / items.length).toFixed(1) : "—";
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-7xl">
    <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-[#126b4a]"><ArrowLeft size={16}/> Member feedback</Link>
    <header className="mt-5 flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-4"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#e9f1de] text-[#126b4a]"><CalendarDays/></span><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">CEC 2027 · EVENT STAGES</p><h1 className="text-3xl font-extrabold">During &amp; post-conference</h1></div></div><button type="button" disabled={exporting || (!totals.during && !totals.post)} onClick={() => void exportAll()} className="inline-flex items-center gap-2 rounded-full border border-[#dfe6df] bg-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"><Download size={15}/>{exporting ? "Preparing CSV…" : "Export all responses"}</button></header>
    {error && <p role="alert" className="mt-6 rounded-xl bg-[#fff5f1] p-4 text-sm text-[#9f422e]">{error}</p>}
    <p className="mt-3 text-xs text-[#68756e]">CSV export includes every response. It creates separate files for the during and post-conference surveys.</p>
    <div className="mt-7 grid gap-5 xl:grid-cols-2"><Stage title="During conference" total={totals.during} rating={average(during)}>{during.length ? during.map(item => <article key={item.id} className="border-t border-[#eef0ec] px-5 py-4"><div className="flex justify-between gap-3 text-xs text-[#849087]"><span>{new Date(item.submitted_at).toLocaleString()}</span><span>{item.overall_rating}/5 · {item.session_usefulness.replaceAll("_", " ")}</span></div><MemberIdentityDetails member={item}/><p className="mt-2 text-sm">{item.comment || "No additional comment."}</p>{item.support_needed && <p className="mt-1 text-xs text-[#68756e]">Needs: {item.support_needed}</p>}</article>) : <p className="p-8 text-center text-sm text-[#849087]">No submissions yet.</p>}</Stage>
      <Stage title="Post conference" total={totals.post} rating={average(post)}>{post.length ? post.map(item => <article key={item.id} className="border-t border-[#eef0ec] px-5 py-4"><div className="flex justify-between gap-3 text-xs text-[#849087]"><span>{new Date(item.submitted_at).toLocaleString()}</span><span>{item.overall_rating}/5 · {item.would_recommend ? "Recommend" : "Would not recommend"}</span></div><MemberIdentityDetails member={item}/><p className="mt-2 text-sm"><b>Valuable:</b> {item.most_valuable || "—"}</p><p className="mt-1 text-sm"><b>Improve:</b> {item.improvement_suggestion || "—"}</p><p className="mt-1 text-xs text-[#68756e]">Topics: {item.future_topics || "—"}</p></article>) : <p className="p-8 text-center text-sm text-[#849087]">No submissions yet.</p>}</Stage></div>
  </div></main>;
}

function Stage({ title, total, rating, children }: { title: string; total: number; rating: string; children: React.ReactNode }) {
  return <section className="overflow-hidden rounded-3xl border border-[#e4e9e1] bg-white"><header className="flex items-center justify-between p-5"><div><h2 className="font-bold">{title}</h2><p className="mt-1 text-xs text-[#849087]">{total} responses · average {rating}/5</p></div></header><div className="max-h-[600px] overflow-auto">{children}</div></section>;
}

function MemberIdentityDetails({ member }: { member: MemberIdentity }) {
  return <p className="mt-2 text-xs leading-5 text-[#68756e]">{[member.full_name, member.email, member.phone, member.premise, member.zone].filter(Boolean).join(" · ") || "Details not collected"}</p>;
}
