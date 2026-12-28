"use client";
import { PendingApprovals } from "@/components/admin/pending-approvals";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Activity, Check, ChevronDown, Download, Filter, Search, Sparkles, Users, X } from "lucide-react";
import type { AreaFeedback } from "@/lib/survey";

type ResponseRow = { id:string; submitted_at:string; full_name:string|null; email:string|null; phone:string|null; premise:string|null; zone:string|null; overall_rating:number; content_rating:number; speaker_rating:number; venue_rating:number; would_attend_again:string; improvement_areas:string[]; best_part:string; improvement_suggestion:string; topics_2027:string; expectations_2027:string; experience_feedback:Record<string, AreaFeedback> };
type Payload = { responses:ResponseRow[]; total:number; sentiment:Record<string,number>; issues:{theme:string;frequency:number;average_severity:number;average_impact:number;priority_score:number;example_summary:string}[]; areas:{area:string;rated:number;poor_or_fair:number;average_rating:number}[]; funnel?:{visits:number;started:number;completed:number} };

export function AdminDashboard({ email }: { email:string }) {
  const [data,setData]=useState<Payload|null>(null);
  const [error,setError]=useState("");
  const [query,setQuery]=useState("");
  const [ratingFilter,setRatingFilter]=useState("");
  const [attendFilter,setAttendFilter]=useState("");
  const [selected,setSelected]=useState<ResponseRow|null>(null);
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [draftRating,setDraftRating]=useState("");
  const [draftAttend,setDraftAttend]=useState("");

  const load=useCallback(async()=>{
    try {
      const params=new URLSearchParams({q:query});
      if(ratingFilter)params.set("rating",ratingFilter);
      if(attendFilter)params.set("attend",attendFilter);
      const r=await fetch(`/api/admin/responses?${params}`);
      const v=await r.json();
      if(!r.ok)throw new Error(v.error || "Unable to load feedback.");
      const responses:ResponseRow[]=(v.responses??[]).map((row:ResponseRow)=>({...row,improvement_areas:row.improvement_areas??[]}));
      setData({...v,responses,total:v.total??responses.length,sentiment:v.sentiment??{},issues:v.issues??[],areas:v.areas??[]});
      setError("");
    } catch(e) {
      setError(e instanceof Error?e.message:"Unable to load feedback.");
    }
  },[query,ratingFilter,attendFilter]);

  useEffect(()=>{const id=setTimeout(()=>void load(),250);return()=>clearTimeout(id);},[load]);

  const exportCsv=()=>{
    if(!data)return;
    const cols=["submitted_at","full_name","email","phone","premise","zone","overall_rating","content_rating","speaker_rating","venue_rating","would_attend_again","improvement_areas","best_part","improvement_suggestion","topics_2027","expectations_2027","experience_feedback"];
    const escape=(x:unknown)=>{
      let value=String(Array.isArray(x)?x.join("; "):x && typeof x === "object" ? JSON.stringify(x) : x??"");
      if(/^[\s\u0000-\u001f]*[=+\-@]/.test(value))value="'"+value;
      return `"${value.replaceAll('"','""')}"`;
    };
    const csv=[cols.join(","),...data.responses.map(r=>cols.map(c=>escape(r[c as keyof ResponseRow])).join(","))].join("\n");
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
    a.download="acpn-cec-feedback.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <main className="min-h-screen bg-[#f7f8f4] px-4 py-7 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos · CEC 2027</p>
          <h1 className="mt-1 text-3xl font-extrabold">Feedback overview</h1>
          <p className="mt-1 text-sm text-[#68756e]">Response reporting · {email}</p>
        </header>
        <PendingApprovals/>

        {error&&<div className="mt-7 rounded-2xl border border-[#f0d1c7] bg-white p-5 text-sm text-[#9f422e]">{error}<button onClick={()=>void load()} className="ml-3 underline">Retry</button></div>}

        <details className="group mt-8">
          <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-[#e4e9e1] bg-white px-4 py-3 font-semibold"><span>Survey metrics</span><ChevronDown size={18} className="text-[#126b4a] transition-transform group-open:rotate-180"/></summary>
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Metric title="Survey visits" value={data?.funnel?.visits??"—"} icon={<Users size={18}/>} sub="Unique browser sessions"/>
            <Metric title="Started filling" value={data?.funnel?.started??"—"} icon={<Activity size={18}/>} sub="Entered at least one answer"/>
            <Metric title="Completed" value={data?.funnel?.completed??"—"} icon={<Check size={18}/>} sub="Successfully submitted"/>
            <Metric title="Total responses" value={data?.total??"—"} icon={<Users size={18}/>} sub="Pre-conference survey"/>
            <Metric title="Average rating" value={data?.responses.length?`${(data.responses.reduce((s,r)=>s+r.overall_rating,0)/data.responses.length).toFixed(1)} / 5`:"—"} icon={<Activity size={18}/>} sub="From loaded responses"/>
            <Metric title="Awaiting analysis" value={data?Math.max(data.total-Object.values(data.sentiment).reduce((a,b)=>a+b,0),0):"—"} icon={<Sparkles size={18}/>} sub="Stored AI classifications"/>
          </div>
        </details>

        <section className="mt-5 overflow-hidden rounded-3xl border border-[#e4e9e1] bg-white">
          <div className="border-b border-[#eef0ec] p-4 sm:p-5">
            <h2 className="font-bold">Individual responses</h2>
            <p className="mt-1 text-xs text-[#849087]">{data?.total??0} total | newest first | up to 200 shown</p>
            <div className="mt-3 flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-3 text-[#849087]" size={16}/>
                <input aria-label="Search responses" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search feedback..." className="w-full rounded-xl border border-[#e4e9e1] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#65a180]"/>
              </div>
              <button type="button" onClick={()=>{setDraftRating(ratingFilter);setDraftAttend(attendFilter);setFiltersOpen(true);}} aria-label="Filter responses" title="Filter responses" className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#e4e9e1] text-[#355346] hover:bg-[#f7f8f4]"><Filter size={17}/>{(ratingFilter||attendFilter)&&<span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#126b4a]"/>}</button>
              <button type="button" onClick={exportCsv} disabled={!data?.responses.length} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#e4e9e1] px-3 text-sm font-semibold disabled:opacity-40"><Download size={15}/><span>Export</span></button>
            </div>
          </div>
          {!data?.responses.length?(
            <div className="border-t border-[#eef0ec] px-6 py-12 text-center">
              <p className="font-semibold">{query||ratingFilter||attendFilter?"No matching responses":"No responses yet"}</p>
              <p className="mt-1 text-sm text-[#849087]">{query||ratingFilter||attendFilter?"Adjust the search or filters.":"Responses will appear here after attendees submit the survey."}</p>
            </div>
          ):(
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-[#f8faf7] text-xs uppercase tracking-wide text-[#849087]"><tr>{["Respondent","Submitted","Overall","Content","Attend again","Improvement areas"].map(h=><th key={h} className="px-5 py-3">{h}</th>)}</tr></thead>
                <tbody>{data.responses.map(r=>(
                  <tr key={r.id} onClick={()=>setSelected(r)} className="cursor-pointer border-t border-[#eef0ec] hover:bg-[#fbfcfa]">
                    <td className="px-5 py-4"><span className="block max-w-[16rem] whitespace-normal wrap-anywhere">{r.full_name || "Earlier response"}</span></td>
                    <td className="px-5 py-4">{new Date(r.submitted_at).toLocaleString()}</td>
                    <td className="px-5 py-4 font-bold text-[#126b4a]">{r.overall_rating} / 5</td>
                    <td className="px-5 py-4">{r.content_rating} / 5</td>
                    <td className="px-5 py-4">{r.would_attend_again}</td>
                    <td className="max-w-xs truncate px-5 py-4 text-[#68756e]">{r.improvement_areas.join(", ")||"—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>

        {filtersOpen&&(
          <div role="presentation" onClick={()=>setFiltersOpen(false)} className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-3 sm:items-center">
            <section role="dialog" aria-modal="true" aria-labelledby="response-filters-title" onClick={e=>e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
              <div className="flex items-center justify-between"><h2 id="response-filters-title" className="text-lg font-bold">Filter responses</h2><button type="button" onClick={()=>setFiltersOpen(false)} aria-label="Close filters" className="grid h-9 w-9 place-items-center rounded-lg border border-[#e4e9e1]"><X size={18}/></button></div>
              <label className="mt-5 block text-sm font-semibold">Overall rating
                <select value={draftRating} onChange={e=>setDraftRating(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dfe6df] bg-white px-3 py-2.5 text-sm"><option value="">Any rating</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} stars</option>)}</select>
              </label>
              <label className="mt-4 block text-sm font-semibold">Would attend again?
                <select value={draftAttend} onChange={e=>setDraftAttend(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dfe6df] bg-white px-3 py-2.5 text-sm"><option value="">Any intent</option><option>Yes</option><option>Maybe</option><option>No</option></select>
              </label>
              <div className="mt-6 flex justify-between gap-3">
                <button type="button" onClick={()=>{setRatingFilter("");setAttendFilter("");setDraftRating("");setDraftAttend("");setFiltersOpen(false);}} className="rounded-lg border border-[#dfe6df] px-4 py-2.5 text-sm font-semibold">Clear filters</button>
                <button type="button" onClick={()=>{setRatingFilter(draftRating);setAttendFilter(draftAttend);setFiltersOpen(false);}} className="rounded-lg bg-[#126b4a] px-5 py-2.5 text-sm font-semibold text-white">Apply filters</button>
              </div>
            </section>
          </div>
        )}

        {selected&&(
          <div role="presentation" onClick={()=>setSelected(null)} className="fixed inset-0 z-50 flex justify-end bg-black/30">
            <aside role="dialog" aria-modal="true" aria-label="Response detail" onClick={e=>e.stopPropagation()} className="h-full w-full max-w-xl overflow-auto bg-white p-6 shadow-2xl sm:p-8">
              <div className="flex justify-between">
                <div><p className="text-xs font-bold uppercase tracking-wide text-[#126b4a]">Response detail</p><h2 className="mt-1 text-xl font-bold">{new Date(selected.submitted_at).toLocaleString()}</h2></div>
                <button type="button" onClick={()=>setSelected(null)} aria-label="Close detail" className="rounded-full bg-[#f2f4f0] px-3 py-2">Close</button>
              </div>
              <div className="mt-6 space-y-5">
                {[
                  ...Object.entries(selected.experience_feedback ?? {}).map(([area,item]):[string,string]=>[area,`${item.rating === "not_applicable" ? "Did not experience" : item.rating === null ? "No rating" : `${item.rating}/5`}${item.comment ? ` — ${item.comment}` : ""}`]),
                  ["Full name",selected.full_name||"Not collected"],
                  ["Email",selected.email||"Not collected"],
                  ["Phone",selected.phone||"Not collected"],
                  ["Pharmacy premises",selected.premise||"Not collected"],
                  ["Zone",selected.zone||"Not collected"],
                  ["Overall rating",`${selected.overall_rating}/5`],
                  ["Content",`${selected.content_rating}/5`],
                  ["Speakers",`${selected.speaker_rating}/5`],
                  ["Venue",`${selected.venue_rating}/5`],
                  ["Attend again",selected.would_attend_again],
                  ["Improvement areas",selected.improvement_areas.join(", ")||"—"],
                  ["Best part",selected.best_part||"—"],
                  ["Suggestion",selected.improvement_suggestion||"—"],
                  ["2027 topics",selected.topics_2027||"—"],
                  ["2027 expectations",selected.expectations_2027||"—"],
                ].map(([label,value])=>(
                  <div key={label}><p className="text-xs font-bold uppercase tracking-wide text-[#849087]">{label}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6">{value}</p></div>
                ))}
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}

function Metric({title,value,icon,sub}:{title:string;value:string|number;icon:ReactNode;sub:string}) {
  return <article className="rounded-3xl border border-[#e4e9e1] bg-white p-5"><div className="flex items-center justify-between text-[#68756e]"><span className="text-sm font-semibold">{title}</span><span className="text-[#126b4a]">{icon}</span></div><p className="mt-4 text-3xl font-extrabold">{value}</p><p className="mt-1 text-xs text-[#849087]">{sub}</p></article>;
}
