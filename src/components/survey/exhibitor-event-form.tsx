"use client";
import { AcpnLogo } from "@/components/acpn-logo";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import type { EventSurveyStage } from "@/lib/survey-availability";

export function ExhibitorEventForm({ stage }: { stage: EventSurveyStage }) {
  const during = stage === "during";
  const [organization, setOrganization] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [status, setStatus] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setStatus("busy"); setError("");
    try {
      const response = await fetch("/api/surveys/exhibitors/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stage, organization, contact_name: name, email, phone, overall_rating: rating, comment, suggestion }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setStatus("done");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Please try again."); setStatus("error"); }
  }

  return <main className="min-h-screen bg-[#f7f8f4] px-5 py-10"><div className="mx-auto max-w-2xl"><Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#126b4a]"><ArrowLeft size={16}/> CEC 2027 feedback</Link><div className="mt-8 mb-4"><AcpnLogo/></div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN LAGOS · CEC 2027</p><h1 className="mt-2 text-3xl font-extrabold">{during ? "Exhibitor feedback during CEC" : "Exhibitor post-conference feedback"}</h1><p className="mt-3 text-sm leading-6 text-[#68756e]">{during ? "Tell us how your exhibition is going and what support would help." : "Tell us about your exhibition experience and how we can improve future conferences."}</p>{status === "done" ? <div className="mt-8 rounded-3xl border border-[#d9e9dc] bg-white p-9 text-center"><CheckCircle2 className="mx-auto text-[#126b4a]" size={40}/><h2 className="mt-4 text-xl font-bold">Thank you for your feedback.</h2></div> : <form onSubmit={submit} className="mt-8 space-y-5 rounded-3xl border border-[#e4e9e1] bg-white p-6 sm:p-9"><div className="grid gap-4 sm:grid-cols-2">{([["Organization name",organization,setOrganization,"text",200],["Contact name",name,setName,"text",150],["Email address",email,setEmail,"email",254],["Phone number",phone,setPhone,"tel",30]] as const).map(([label,value,set,type,max])=><label key={label} className="block text-sm font-semibold">{label} <span className="text-[#c75238]">*</span><input required type={type} maxLength={max} value={value} onChange={e=>set(e.target.value)} className="mt-2 block w-full rounded-xl border border-[#e4e9e1] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label>)}</div><fieldset><legend className="mb-3 text-sm font-semibold">{during ? "How is your exhibition experience so far?" : "How would you rate your overall exhibition experience?"} <span className="text-[#c75238]">*</span></legend><div className="flex flex-wrap gap-2">{[1,2,3,4,5].map(n=><label key={n} className={`cursor-pointer rounded-xl border px-4 py-3 text-sm ${rating===n?"border-[#126b4a] bg-[#eaf3ec] text-[#126b4a]":"border-[#e4e9e1] text-[#68756e]"}`}><input required type="radio" name="rating" className="sr-only" checked={rating===n} onChange={()=>setRating(n)}/>{n} <span className="text-xs">{["Poor","Fair","Good","Very good","Excellent"][n-1]}</span></label>)}</div></fieldset><label className="block text-sm font-semibold">{during ? "What is working well or causing difficulty?" : "What value did the exhibition provide to your organization?"}<textarea maxLength={3000} rows={3} value={comment} onChange={e=>setComment(e.target.value)} className="mt-2 block w-full rounded-xl border border-[#e4e9e1] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label><label className="block text-sm font-semibold">{during ? "What support do you need from the event team?" : "What should we improve for future exhibitors?"}<textarea maxLength={3000} rows={3} value={suggestion} onChange={e=>setSuggestion(e.target.value)} className="mt-2 block w-full rounded-xl border border-[#e4e9e1] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label>{status === "error" && <p role="alert" className="rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}<button disabled={status === "busy"} className="w-full rounded-full bg-[#126b4a] py-3.5 font-bold text-white disabled:opacity-60">{status === "busy" ? "Submitting…" : "Submit feedback"}</button></form>}</div></main>;
}
