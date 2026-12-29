"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Ticket, X } from "lucide-react";

export function CecRegistrationModal({ label = "Register for CEC 2027", className, autoOpen = false }: { label?: string; className?: string; autoOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!autoOpen) return;
    timer.current = setTimeout(() => { setOpen(true); }, 10_000);
    return () => { if (timer.current !== null) clearTimeout(timer.current); };
  }, [autoOpen]);
  function show() {
    if (timer.current !== null) clearTimeout(timer.current);
    setOpen(true);
  }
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
    <button ref={trigger} type="button" onClick={show} aria-haspopup="dialog" className={className ?? "inline-flex items-center justify-center gap-2 rounded-full bg-[#d8ee9a] px-6 py-3.5 font-bold text-[#0b4933] transition hover:bg-[#e7f5c2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#126b4a]"}>
      <Ticket size={18} aria-hidden="true"/>{label}
    </button>
    {open && <dialog ref={dialog} aria-labelledby={titleId} onClose={() => { setOpen(false); trigger.current?.focus(); }} onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }} className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto overscroll-contain rounded-[1.75rem] border-0 bg-white p-0 text-[#17231d] shadow-2xl backdrop:bg-[#031d15]/70 backdrop:backdrop-blur-sm">
      <div className="relative">
        <button type="button" onClick={close} aria-label="Close CEC registration" className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full border border-[#dfe6df] bg-white text-[#0b4933] shadow-sm transition hover:bg-[#edf5ec] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#126b4a]"><X size={19}/></button>
        <h2 id={titleId} className="sr-only">CEC 2027 registration</h2>
        <div className="bg-[#e4f4fc] p-2 pt-16 sm:p-3 sm:pt-16">
          <Image src="/cec-2027.jpeg" width={1275} height={1280} sizes="(max-width: 640px) 100vw, 576px" alt="ACPN Lagos Continuing Education Conference 2027 poster: Innovate, Lead, Grow" className="h-auto w-full rounded-xl object-contain"/>
        </div>
        <div className="bg-white p-4 sm:px-6">
          <Link href="https://acpnlag.org/conference" onClick={close} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#126b4a] px-5 py-3.5 text-center text-sm font-bold text-white transition hover:bg-[#0b4933] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#126b4a]">Register for CEC 2027 <ArrowRight size={17}/></Link>
        </div>
      </div>
    </dialog>}
  </>;
}
