"use client";
import { AcpnLogo } from "@/components/acpn-logo";

import { useEffect, useState } from "react";
import { ArrowDown, CalendarDays, Check, CheckCircle2, ChevronRight, Clock3, MapPin } from "lucide-react";
import { SectionHeading } from "@/components/ui/section-heading";
import { RatingGroup } from "@/components/survey/rating-group";
import { ExperienceFeedback } from "@/components/survey/experience-feedback";
import { improvementAreas, type PreconferenceResponse } from "@/lib/survey";
import { isEventSurveyOpen, type EventSurveyStage } from "@/lib/survey-availability";

const emptyResponse: PreconferenceResponse = {
  full_name: "", email: "", phone: "", premise: "", zone: "", experience_feedback: {},
  overall_rating: 0, content_rating: 0, speaker_rating: 0, venue_rating: 0,
  would_attend_again: "", improvement_areas: [], best_part: "", improvement_suggestion: "",
  topics_2027: "", expectations_2027: "",
};

export default function Home() {
  const [openEventStage, setOpenEventStage] = useState<EventSurveyStage | null>(null);
  useEffect(() => {
    const refresh = () => setOpenEventStage(isEventSurveyOpen("during") ? "during" : isEventSurveyOpen("post") ? "post" : null);
    const initial = window.setTimeout(refresh, 0);
    const timer = window.setInterval(refresh, 60_000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, []);
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState("");
  const [form, setForm] = useState<PreconferenceResponse>(emptyResponse);
  const [status, setStatus] = useState<"idle" | "submitting" | "error" | "done">("idle");
  const [error, setError] = useState("");
  const [activitySessionId, setActivitySessionId] = useState("");
  useEffect(() => {
    let sessionId = window.localStorage.getItem("preconference-survey-session");
    if (!sessionId) {
      sessionId = window.crypto.randomUUID();
      window.localStorage.setItem("preconference-survey-session", sessionId);
    }
    setActivitySessionId(sessionId);
    void fetch("/api/surveys/preconference/activity", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId, event: "visit" }), keepalive: true }).catch(() => {});
  }, []);
  const recordActivity = (event: "start" | "complete") => {
    if (!activitySessionId) return;
    void fetch("/api/surveys/preconference/activity", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: activitySessionId, event }), keepalive: true }).catch(() => {});
  };
  const update = <K extends keyof PreconferenceResponse>(key: K, value: PreconferenceResponse[K]) => {
    if (step === 0 && !form.full_name && !form.email && !form.phone && !form.premise && !form.zone && value !== "") recordActivity("start");
    setForm((current) => ({ ...current, [key]: value }));
  };
  const toggleArea = (area: string) => update("improvement_areas", form.improvement_areas.includes(area) ? form.improvement_areas.filter((item) => item !== area) : [...form.improvement_areas, area]);

  const stepTitles = ["Your details", "CEC 2026 experience", "Conference areas", "Help us improve", "Looking ahead"];

  function goToStep(nextStep: number) {
    setStepError("");
    if (status === "error") { setStatus("idle"); setError(""); }
    setStep(nextStep);
    document.getElementById("survey")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function nextStep() {
    if (step === 0) {
      const { full_name, email, phone, premise, zone } = form;
      if (!full_name.trim() || !email.trim() || !phone.trim() || !premise.trim() || !zone.trim()) {
        setStepError("Please complete all your details before continuing.");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setStepError("Please enter a valid email address.");
        return;
      }
      if (!/^[+\d\s().-]+$/.test(phone.trim()) || phone.replace(/\D/g, "").length < 7) {
        setStepError("Please enter a valid phone number with at least seven digits.");
        return;
      }
    }
    if (step === 1 && (!form.overall_rating || !form.content_rating || !form.speaker_rating || !form.venue_rating || !form.would_attend_again)) {
      setStepError("Please answer each rating question and tell us whether you would attend again.");
      return;
    }
    goToStep(step + 1);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 4) { nextStep(); return; }
    setStatus("submitting"); setError("");
    try {
      const response = await fetch("/api/surveys/preconference", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't save your response.");
      recordActivity("complete");
      setStatus("done");
    } catch (e) { setError(e instanceof Error ? e.message : "Please try again."); setStatus("error"); }
  }

  return <main className="min-h-screen">
    <header className="border-b border-[#e4e9e1] bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8"><a href="#top" className="flex items-center gap-3" aria-label="ACPN Lagos home"><AcpnLogo/><span className="leading-tight"><strong className="block text-sm tracking-wide">ACPN LAGOS CEC FEEDBACK FORM</strong><span className="text-xs text-[#68756e]">Continuing Education Conference 2027</span></span></a><span className="hidden rounded-full bg-[#edf5ed] px-4 py-2 text-xs font-semibold text-[#126b4a] sm:inline-flex">CEC 2027 · Lagos</span></div></header>

    <section id="top" className="relative overflow-hidden bg-[#0b4933] text-white"><div className="absolute -right-20 -top-32 h-[480px] w-[480px] rounded-full border border-white/10"/><div className="absolute -right-5 -top-16 h-[350px] w-[350px] rounded-full border border-white/10"/><div className="relative mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.2fr_.8fr] lg:items-center"><div><h1 className="max-w-3xl text-4xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">Let’s make the next CEC <span className="text-[#d8ee9a]">even better.</span></h1><p className="mt-6 max-w-xl text-base leading-7 text-white/75 sm:text-lg">Tell us what worked at CEC 2026 and what you’d like to see in 2027. Your honest feedback helps us create a more useful, inspiring experience for every pharmacist.</p><a href="#survey" className="mt-9 inline-flex items-center gap-2 rounded-full bg-[#d8ee9a] px-6 py-3.5 font-bold text-[#123e2d] transition hover:bg-[#e7f5c2]">Take the survey <ArrowDown size={17}/></a></div><div className="rounded-[28px] border border-white/15 bg-white/[.07] p-6 backdrop-blur sm:p-8"><div className="mb-6 flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-[.15em] text-[#d8ee9a]">Save the dates</span><CalendarDays className="text-[#d8ee9a]" size={20}/></div><h2 className="text-2xl font-bold">ACPN Lagos CEC 2027</h2><p className="mt-2 text-sm leading-6 text-[#d8ee9a]"><strong>Theme:</strong> Innovate, Lead, Grow: Building a Profitable and Patient-Centred Pharmacy in a Digital Age</p><div className="mt-8 space-y-4 border-t border-white/15 pt-6"><p className="flex items-center gap-3 text-sm"><CalendarDays size={17} className="text-[#d8ee9a]"/> March 16–18, 2027</p><p className="flex items-center gap-3 text-sm"><MapPin size={17} className="text-[#d8ee9a]"/> 10 Degrees Events Centre, Oregun, Lagos</p></div><div className="mt-7 flex items-center gap-2 text-xs text-white/55"><Clock3 size={14}/> Your feedback helps shape the programme</div></div></div></section>

    <section id="survey" className="mx-auto max-w-4xl scroll-mt-6 px-5 py-14 sm:px-8 sm:py-20"><div className="mb-9"><div className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">CEC 2026 reflection</div><h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Your experience matters.</h2><p className="mt-3 max-w-2xl text-sm leading-6 text-[#68756e]">Your feedback will help us plan a better conference for you and your practice.</p></div>
      {status === "done" ? <div className="rounded-3xl border border-[#d9e9dc] bg-white p-9 text-center shadow-sm sm:p-14"><span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#e8f3e7] text-[#126b4a]"><CheckCircle2 size={32}/></span><h2 className="mt-6 text-2xl font-bold">Thank you for sharing.</h2><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#68756e]">Your feedback has been received. It will help shape the CEC 2027 experience.</p></div> : <form onSubmit={submit} className="space-y-5">
        <div className="rounded-3xl border border-[#e4e9e1] bg-white px-6 py-5 sm:px-9">
          <div className="flex items-center justify-between gap-4"><p className="text-sm font-bold text-[#126b4a]">Step {step + 1} of {stepTitles.length}</p><p aria-live="polite" className="text-sm text-[#68756e]">{stepTitles[step]}</p></div>
          <div className="mt-3 grid grid-cols-5 gap-2" aria-hidden="true">{stepTitles.map((title, index) => <span key={title} className={`h-1.5 rounded-full ${index <= step ? "bg-[#126b4a]" : "bg-[#e8ede6]"}`}/>)}</div>
        </div>
        <div className="rounded-3xl border border-[#e4e9e1] bg-white p-6 shadow-[0_8px_30px_rgba(24,37,31,.035)] sm:p-9">
        {step === 0 && <section><SectionHeading number="01" title="Your details" detail="Please provide your contact and pharmacy details with your feedback."/><div className="grid gap-5 sm:grid-cols-2">{([ ["full_name", "Full name", "text", "name", 150], ["email", "Email address", "email", "email", 254], ["phone", "Phone number", "tel", "tel", 30], ["premise", "Pharmacy premises", "text", "organization", 200], ["zone", "Zone", "text", "off", 120] ] as const).map(([key,label,type,autoComplete,max])=><label key={key} className="block text-sm font-semibold">{label} <span className="text-[#c75238]">*</span><input required type={type} autoComplete={autoComplete} maxLength={max} value={form[key]} onChange={e=>update(key,e.target.value)} className="mt-2 block w-full rounded-xl border border-[#e4e9e1] bg-[#fcfdfa] px-4 py-3 font-normal outline-none focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]"/></label>)}</div></section>}
        {step === 1 && <section><SectionHeading number="02" title="Looking back at CEC 2026" detail="Rate each area from 1 (poor) to 5 (excellent)."/><div className="divide-y divide-[#eef0ec]"><RatingGroup name="overall" label="Overall, how would you rate your CEC 2026 experience?" value={form.overall_rating} onChange={(v)=>update("overall_rating",v)}/><RatingGroup name="content" label="How relevant and useful was the conference content?" value={form.content_rating} onChange={(v)=>update("content_rating",v)}/><RatingGroup name="speaker" label="How would you rate the speakers and facilitators?" value={form.speaker_rating} onChange={(v)=>update("speaker_rating",v)}/><RatingGroup name="venue" label="How was the venue and overall event experience?" value={form.venue_rating} onChange={(v)=>update("venue_rating",v)}/></div><fieldset className="mt-6"><legend className="mb-3 text-sm font-semibold">Would you attend CEC again? <span className="text-[#c75238]">*</span></legend><div className="flex flex-wrap gap-2">{["Yes","Maybe","No"].map((option)=><label key={option} className={`cursor-pointer rounded-full border px-5 py-2.5 text-sm font-semibold ${form.would_attend_again===option?"border-[#126b4a] bg-[#eaf3ec] text-[#0b6041]":"border-[#e4e9e1] text-[#68756e] hover:border-[#9cbba7]"}`}><input className="sr-only" type="radio" name="attend" value={option} required checked={form.would_attend_again===option} onChange={()=>update("would_attend_again",option)}/>{option}</label>)}</div></fieldset></section>}

        {step === 2 && <ExperienceFeedback value={form.experience_feedback} onChange={(value) => update("experience_feedback", value)}/>}
        {step === 3 && <section><SectionHeading number="04" title="Help us improve" detail="What stood out, and where can we do better? (Optional)"/><label className="mb-6 block text-sm font-semibold">What was the best part of CEC 2026?<textarea value={form.best_part} onChange={(e)=>update("best_part",e.target.value)} maxLength={2000} rows={3} placeholder="A session, conversation, moment or idea you’re taking back to your practice…" className="mt-2.5 block w-full resize-y rounded-2xl border border-[#e4e9e1] bg-[#fcfdfa] px-4 py-3 text-sm font-normal outline-none placeholder:text-[#9aa59d] focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]"/></label><fieldset><legend className="mb-3 text-sm font-semibold">Which areas could be improved?</legend><p className="mb-3 text-xs text-[#859089]">Select all that apply</p><div className="grid gap-2 sm:grid-cols-2">{improvementAreas.map((area)=><label key={area} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${form.improvement_areas.includes(area)?"border-[#9bbda5] bg-[#f0f6ee] text-[#174d36]":"border-[#edf0eb] text-[#4f5d55] hover:bg-[#fcfdfa]"}`}><span className={`grid h-[18px] w-[18px] place-items-center rounded border ${form.improvement_areas.includes(area)?"border-[#126b4a] bg-[#126b4a] text-white":"border-[#cbd4cc] bg-white"}`}>{form.improvement_areas.includes(area)&&<Check size={13}/>}</span><input type="checkbox" className="sr-only" checked={form.improvement_areas.includes(area)} onChange={()=>toggleArea(area)}/>{area}</label>)}</div></fieldset><label className="mt-6 block text-sm font-semibold">What one change would most improve next year’s conference?<textarea value={form.improvement_suggestion} onChange={(e)=>update("improvement_suggestion",e.target.value)} maxLength={3000} rows={3} placeholder="Share a specific idea or suggestion…" className="mt-2.5 block w-full resize-y rounded-2xl border border-[#e4e9e1] bg-[#fcfdfa] px-4 py-3 text-sm font-normal outline-none placeholder:text-[#9aa59d] focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]"/></label></section>}

        {step === 4 && <section><SectionHeading number="05" title="Look ahead to 2027" detail="Help us build a programme that meets the moment."/><label className="mb-6 block text-sm font-semibold">What topics would you most like to explore at CEC 2027?<textarea value={form.topics_2027} onChange={(e)=>update("topics_2027",e.target.value)} maxLength={2000} rows={3} placeholder="For example: digital health, business growth, patient-centred care…" className="mt-2.5 block w-full resize-y rounded-2xl border border-[#dce5d7] bg-white px-4 py-3 text-sm font-normal outline-none placeholder:text-[#9aa59d] focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]"/></label><label className="block text-sm font-semibold">What would make CEC 2027 especially valuable for you?<textarea value={form.expectations_2027} onChange={(e)=>update("expectations_2027",e.target.value)} maxLength={2000} rows={3} placeholder="What would you like to learn, take away or be able to do?" className="mt-2.5 block w-full resize-y rounded-2xl border border-[#dce5d7] bg-white px-4 py-3 text-sm font-normal outline-none placeholder:text-[#9aa59d] focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]"/></label></section>}

        <div className="mt-8 border-t border-[#eef0ec] pt-6">
          {(stepError || status === "error") && <div role="alert" className="mt-4 rounded-xl border border-[#f0d1c7] bg-[#fff5f1] px-4 py-3 text-sm text-[#9f422e]">{stepError || error}</div>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            {step > 0 ? <button type="button" disabled={status === "submitting"} onClick={() => goToStep(step - 1)} className="rounded-full border border-[#dfe6df] px-6 py-3.5 text-sm font-bold text-[#355346] disabled:opacity-60">Back</button> : <span/>}
            {step < 4 ? <button type="button" onClick={nextStep} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#126b4a] px-6 py-3.5 text-sm font-bold text-white hover:bg-[#0b4933]">Continue <ChevronRight size={17}/></button> : <button type="submit" disabled={status === "submitting"} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#126b4a] px-6 py-3.5 text-sm font-bold text-white hover:bg-[#0b4933] disabled:opacity-70">{status === "submitting" ? "Sending your feedback…" : "Submit feedback"} <ChevronRight size={17}/></button>}
          </div>
        </div>
        </div>
      </form>}
      <footer className="mt-10 flex flex-col justify-between gap-3 border-t border-[#e4e9e1] pt-5 text-xs text-[#849087] sm:flex-row"><span>ACPN Lagos State · Continuing Education Conference</span><span>March 16–18, 2027 · 10 Degrees Events Centre, Oregun, Lagos</span><nav aria-label="Other conference surveys" className="flex flex-wrap gap-3"><a className="underline" href="/conference/surveys/partners">Exhibitor & sponsor survey</a>{openEventStage && <><a className="underline" href={`/conference/surveys/${openEventStage}`}>{openEventStage === "during" ? "During-event member survey" : "Post-conference member survey"}</a><a className="underline" href={`/conference/surveys/exhibitors/${openEventStage}`}>{openEventStage === "during" ? "During-event exhibitor survey" : "Post-conference exhibitor survey"}</a></>}</nav></footer>
    </section>
  </main>;
}
