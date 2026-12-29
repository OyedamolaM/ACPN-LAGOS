"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, MapPin, Ticket, X } from "lucide-react";
import { cec2027 } from "@/lib/site";

export function CecRegistrationModal({ label = "Register for CEC 2027", className }: { label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [open]);
  function close() {
    dialog.current?.close();
    setOpen(false);
    trigger.current?.focus();
  }
  return <>
    <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={className ?? "inline-flex items-center justify-center gap-2 rounded-full bg-[#d8ee9a] px-6 py-3.5 font-bold text-[#0b4933] transition hover:bg-[#e7f5c2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#126b4a]"}>
      <Ticket size={18} aria-hidden="true"/>{label}
    </button>
    {open && <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId} onClose={() => { setOpen(false); trigger.current?.focus(); }} onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }} className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto overscroll-contain rounded-[1.75rem] border-0 bg-white p-0 text-[#17231d] shadow-2xl backdrop:bg-[#031d15]/70 backdrop:backdrop-blur-sm">
      <div className="relative grid sm:grid-cols-[.95fr_1.05fr]">
        <button type="button" onClick={close} aria-label="Close CEC registration" className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full border border-[#dfe6df] bg-white text-[#0b4933] shadow-sm transition hover:bg-[#edf5ec] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#126b4a]"><X size={19}/></button>
        <section className="relative overflow-hidden bg-[#0b4933] px-6 py-8 text-white sm:px-8 sm:py-10">
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-16 h-64 w-64 rounded-full border-[40px] border-[#d8ee9a]/[.07]"/>
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.14em]"><span className="h-1.5 w-1.5 rounded-full bg-[#d8ee9a]"/>ACPN Lagos</span>
            <p className="mt-7 text-xs font-semibold uppercase tracking-[.18em] text-[#d8ee9a]">Continuing Education Conference</p>
            <h2 id={titleId} className="mt-3 text-4xl font-extrabold tracking-tight">CEC <span className="text-[#d8ee9a]">2027</span></h2>
            <p className="mt-4 text-2xl font-bold leading-tight">{cec2027.title}</p>
            <p className="mt-3 text-sm leading-6 text-white/75">{cec2027.theme}</p>
            <div className="mt-8 space-y-5 border-t border-white/15 pt-6">
              <div className="flex items-start gap-3"><CalendarDays size={20} className="mt-0.5 shrink-0 text-[#d8ee9a]"/><div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-white/60">Save the dates</p><p className="mt-1 text-sm font-semibold">{cec2027.dates}</p></div></div>
              <div className="flex items-start gap-3"><MapPin size={20} className="mt-0.5 shrink-0 text-[#d8ee9a]"/><div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-white/60">Meet us at</p><p className="mt-1 text-sm font-semibold leading-6">{cec2027.venue}</p></div></div>
            </div>
          </div>
        </section>
        <section className="flex flex-col px-6 py-8 sm:px-8 sm:pb-9 sm:pt-20">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#edf5ec] text-[#126b4a]"><Ticket size={24}/></span>
          <h3 className="mt-5 text-2xl font-extrabold tracking-tight">Join us at CEC 2027</h3>
          <p id={descriptionId} className="mt-3 text-sm leading-6 text-[#68756e]">Continue with your ACPN Lagos account to complete your conference registration.</p>
          <ol className="mt-6 space-y-4">{["Sign in with your existing account", "Review the conference details", "Complete your registration"].map((step, index) => <li key={step} className="flex items-center gap-3 text-sm"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#f1f5ee] text-xs font-bold text-[#126b4a]">{index + 1}</span>{step}</li>)}</ol>
          <div className="mt-6 flex items-start gap-2 rounded-xl bg-[#f7f8f4] p-3 text-xs leading-5 text-[#526653]"><Check size={16} className="mt-0.5 shrink-0 text-[#126b4a]"/><p>One ACPN account for membership and the conference. No second account needed.</p></div>
          <Link href={cec2027.registrationHref} onClick={close} className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#126b4a] px-5 py-3.5 text-center text-sm font-bold text-white transition hover:bg-[#0b4933] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#126b4a]">Continue to registration <ArrowRight size={17}/></Link>
          <p className="mt-3 text-center text-xs leading-5 text-[#68756e]">You will be asked to sign in if needed.</p>
          <button type="button" onClick={close} className="mt-4 self-center px-3 py-2 text-sm font-semibold text-[#68756e] hover:text-[#126b4a]">Maybe later</button>
        </section>
      </div>
    </dialog>}
  </>;
}
