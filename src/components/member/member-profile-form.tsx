"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Save } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { normalizePhone } from "@/lib/messaging/shared";
import { isMemberProfileComplete } from "@/lib/member-profile-completion";
import { BirthDateInput } from "@/components/member/birth-date-input";
import { memberProfileError } from "@/lib/member-profile-error";

export type MemberProfile = {
  user_id: string;
  first_name: string;
  middle_names: string;
  surname: string;
  member_class: string;
  gender: string;
  date_of_birth: string | null;
  graduation_year: number | null;
  graduation_school: string;
  pcn_number: string;
  whatsapp_phone: string;
  premise_name: string;
  premise_address: string;
  office_phone: string;
  company_email: string;
  zone: string;
  lga: string;
  lcda: string;
  practice_type: string;
  zone_position: string;
  zone_position_other: string;
  practice_role: string;
  has_emblem: boolean | null;
  directory_visible: boolean;
  birthday_visible: boolean;
  profile_status: string;
  pcn_verification_status: string;
  review_message: string;
  submitted_at: string | null;
};

type EditableProfile = Omit<MemberProfile, "user_id" | "profile_status" | "pcn_verification_status" | "review_message" | "submitted_at" | "graduation_year" | "date_of_birth" | "birthday_visible"> & {
  graduation_year: string;
  date_of_birth: string;
};

export function MemberProfileForm({ userId, email, initialProfile }: { userId: string; email: string; initialProfile: MemberProfile }) {
  const router = useRouter();
  const [form, setForm] = useState<EditableProfile>({
    first_name: initialProfile.first_name, middle_names: initialProfile.middle_names, surname: initialProfile.surname,
    member_class: initialProfile.member_class, gender: initialProfile.gender, date_of_birth: initialProfile.date_of_birth ?? "",
    graduation_year: initialProfile.graduation_year?.toString() ?? "", graduation_school: initialProfile.graduation_school,
    pcn_number: initialProfile.pcn_number, whatsapp_phone: initialProfile.whatsapp_phone, premise_name: initialProfile.premise_name,
    premise_address: initialProfile.premise_address, office_phone: initialProfile.office_phone, company_email: initialProfile.company_email,
    zone: initialProfile.zone, lga: initialProfile.lga, lcda: initialProfile.lcda, practice_type: initialProfile.practice_type,
    zone_position: initialProfile.zone_position, zone_position_other: initialProfile.zone_position_other ?? "",
    practice_role: initialProfile.practice_role, has_emblem: initialProfile.has_emblem,
    directory_visible: initialProfile.directory_visible,
  });
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  function goToStep(next: number) {
    if (next > step && !formRef.current?.reportValidity()) return;
    setError(""); setStep(next);
    requestAnimationFrame(() => {
      headingRef.current?.focus({ preventScroll: true });
      formRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    });
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const update = (key: keyof EditableProfile, value: string | boolean | null) => setForm(current => ({ ...current, [key]: value }));

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 0) { goToStep(1); return; }
    if (!isMemberProfileComplete(form)) { setError("Complete the required details in both steps before submitting."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const supabase = createSupabaseBrowserClient();
      const { data: savedProfile, error: saveError } = await supabase.from("member_profiles").update({
        first_name: form.first_name, middle_names: form.middle_names, surname: form.surname,
        member_class: form.member_class, gender: form.gender,
        date_of_birth: form.date_of_birth || null,
        graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
        graduation_school: form.graduation_school,
        pcn_number: form.pcn_number.trim().toUpperCase(),
        whatsapp_phone: normalizePhone(form.whatsapp_phone), premise_name: form.premise_name,
        premise_address: form.premise_address, office_phone: normalizePhone(form.office_phone), company_email: form.company_email,
        zone: form.zone, lga: form.lga, lcda: form.lcda, practice_type: form.practice_type,
        zone_position: form.zone_position, zone_position_other: form.zone_position_other,
        practice_role: form.practice_role, has_emblem: form.has_emblem,
        directory_visible: form.directory_visible,
        updated_at: new Date().toISOString(),
      }).eq("user_id", userId).select("user_id").maybeSingle();
      if (saveError) throw saveError;
      if (!savedProfile) throw { message: "Member profile not found" };
      const { error: submitError } = await supabase.rpc("submit_my_member_profile");
      if (submitError) throw submitError;
      setNotice("Your profile changes have been sent to an administrator for verification.");
      router.replace("/member"); router.refresh();
    } catch (cause) {
      setError(memberProfileError(cause));
    } finally { setBusy(false); }
  }

  const textInput = (key: keyof EditableProfile, label: string, type: string, max: number | undefined, required = false) => <label key={key} className="block text-sm font-semibold">{label}{required && <span className="ml-1 text-[#c75238]">*</span>}<input required={required} type={type} min={key === "graduation_year" ? 1950 : undefined} max={key === "graduation_year" ? 2100 : undefined} step={type === "number" ? 1 : undefined} maxLength={max} value={String(form[key] ?? "")} onChange={event => update(key, event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white px-4 py-3 font-normal outline-none focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]"/></label>;

  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-3xl">
    <Link href="/member" className="inline-flex items-center gap-2 text-sm font-semibold text-[#126b4a]"><ArrowLeft size={16}/> Member home</Link>
    <h1 className="mt-2 text-3xl font-extrabold">Your profile</h1><p className="mt-2 text-sm leading-6 text-[#68756e]">Complete your membership profile.</p>
    <form ref={formRef} onSubmit={submit} className="mt-6 scroll-mt-6 rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-8">
      <ol aria-label="Profile steps" className="mb-7 grid grid-cols-2 gap-3">{["Personal & education", "Pharmacy & practice"].map((label,index)=><li key={label} aria-current={step===index?"step":undefined} className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold sm:text-sm ${step===index?"border-[#126b4a] bg-[#edf5ec] text-[#126b4a]":"border-[#e4e9e1] text-[#68756e]"}`}><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${step===index?"bg-[#126b4a] text-white":"bg-[#f2f4ef]"}`}>{step>index?<Check size={15} aria-hidden="true"/>:index+1}</span>{label}</li>)}</ol>
      <p className="text-xs font-bold uppercase tracking-wide text-[#68756e]">Step {step+1} of 2</p>
      <h2 ref={headingRef} tabIndex={-1} className="mt-2 text-lg font-extrabold outline-none">{step===0?"Personal and education details":"Pharmacy and practice details"}</h2>
      <fieldset hidden={step!==0} disabled={busy || step!==0} className="mt-5 min-w-0">
        <legend className="sr-only">Personal and education details</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {textInput("first_name","First name","text",undefined,true)}
          {textInput("surname","Surname","text",undefined,true)}
          {textInput("middle_names","Middle names (optional)","text",undefined)}
          {textInput("pcn_number","PCN registration number","text",40,true)}
          {textInput("whatsapp_phone","WhatsApp number","tel",30,true)}
          <label className="block text-sm font-semibold">Member class<span className="ml-1 text-[#c75238]">*</span><select required value={form.member_class} onChange={event=>update("member_class",event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white px-4 py-3 font-normal"><option value="">Select</option><option value="Regular">Regular</option><option value="MAW">MAW</option><option value="FPSN">FPSN</option><option value="DCPharm">DCPharm</option></select></label>
          <label className="block text-sm font-semibold">Gender<span className="ml-1 text-[#c75238]">*</span><select required value={form.gender} onChange={event=>update("gender",event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white px-4 py-3 font-normal"><option value="">Select</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option><option value="prefer_not_to_say">Prefer not to say</option></select></label>
          <BirthDateInput value={form.date_of_birth} onChange={value=>update("date_of_birth",value)}/>
          {textInput("graduation_year","Year of graduation","number",4,true)}
          {textInput("graduation_school","School of graduation","text",200,true)}
        </div>
      </fieldset>
      <fieldset hidden={step!==1} disabled={busy || step!==1} className="mt-5 min-w-0">
        <legend className="sr-only">Pharmacy and practice details</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {textInput("premise_name","Pharmacy premises name","text",200,true)}
          {textInput("zone","Zone of practice","text",120,true)}
          {textInput("premise_address","Premises address","text",300,true)}
          {textInput("office_phone","Office telephone","tel",30,true)}
          {textInput("company_email","Company email","email",254,true)}
          <label className="block text-sm font-semibold">Professional role<span className="ml-1 text-[#c75238]">*</span><select required value={form.practice_role} onChange={event=>update("practice_role",event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white px-4 py-3 font-normal"><option value="">Select</option><option value="owner">Pharmacy owner</option><option value="superintendent">Superintendent</option><option value="pharmacist">Pharmacist</option><option value="full_time_pharmacist">Full-time pharmacist</option><option value="intern">Intern</option><option value="staff">Staff</option><option value="corporate">Corporate</option><option value="other">Other</option></select></label>
          <label className="block text-sm font-semibold">Type of practice<span className="ml-1 text-[#c75238]">*</span><select required value={form.practice_type} onChange={event=>update("practice_type",event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white px-4 py-3 font-normal"><option value="">Select</option><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="distribution">Distribution</option></select></label>
          <label className="block text-sm font-semibold">Has a pharmacy emblem?<span className="ml-1 text-[#c75238]">*</span><select required value={form.has_emblem===null?"":form.has_emblem?"yes":"no"} onChange={event=>update("has_emblem",event.target.value===""?null:event.target.value==="yes")} className="mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white px-4 py-3 font-normal"><option value="">Select</option><option value="yes">Yes</option><option value="no">No</option></select></label>
          {textInput("lga","LGA (optional)","text",120)}
          {textInput("lcda","LCDA (optional)","text",120)}
        <label className="block text-sm font-semibold">Leadership position<select value={form.zone_position} onChange={event => update("zone_position",event.target.value)} className="mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white px-4 py-3 font-normal"><option value="">Select (optional)</option><optgroup label="Zone executives"><option value="zonal_coordinator">Zonal Coordinator</option><option value="past_zonal_coordinator">Past Zonal Coordinator</option><option value="zonal_secretary">Zonal Secretary</option><option value="past_zonal_secretary">Past Zonal Secretary</option><option value="assistant_zonal_secretary">Assistant Zonal Secretary</option><option value="vice_zonal_secretary">Vice Zonal Secretary</option><option value="immediate_past_zonal_secretary">Immediate Past Secretary</option><option value="ipc_internal_auditor">IPC Internal Auditor</option><option value="publicity_secretary">Publicity Secretary</option><option value="financial_secretary">Financial Secretary</option><option value="treasurer">Treasurer</option></optgroup><optgroup label="State executives"><option value="state_chairman">State Chairman</option><option value="state_vice_chairman">State Vice Chairman</option><option value="immediate_past_state_chairman">Immediate Past Chairman</option></optgroup><option value="other">Other</option></select></label>
          {form.zone_position==="other"&&textInput("zone_position_other","Specify position","text",120,true)}
        </div>
      </fieldset>
      {error&&<p role="alert" className="mt-5 rounded-xl bg-[#fff5f1] p-3 text-sm leading-6 text-[#9f422e]">{error}</p>}{notice&&<p role="status" className="mt-5 rounded-xl bg-[#f2f7ef] p-3 text-sm text-[#31593e]">{notice}</p>}
      <div className="mt-7 border-t border-[#eef0ec] pt-5">
        {step===1&&initialProfile.profile_status!=="active"&&<p className="mb-4 text-xs leading-5 text-[#79847d]">Submitting sends both steps to the ACPN Lagos admin review queue.</p>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          {step===1?<button type="button" disabled={busy} onClick={()=>goToStep(0)} className="inline-flex items-center justify-center gap-2 rounded-full border border-[#dfe6df] px-5 py-3.5 text-sm font-bold text-[#355346] disabled:opacity-60"><ArrowLeft size={17}/> Back</button>:<span/>}
          <button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#126b4a] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#0b4933] disabled:opacity-60">{busy?<LoaderCircle className="animate-spin" size={17}/>:step===0?<ArrowRight size={17}/>:<Save size={17}/>} {step===0?"Continue to pharmacy details":initialProfile.profile_status==="active"?"Save and request verification":"Submit for review"}</button>
        </div>
      </div>
    </form>
  </div></main>;
}
