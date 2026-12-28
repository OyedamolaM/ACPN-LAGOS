"use client";
import { ReactNode, useRef } from "react";

export function ModalButton({ label, children }: { label: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" onClick={() => dialog.current?.showModal()} className="mt-5 rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white">{label}</button>
    <dialog ref={dialog} aria-label={label} className="m-auto h-dvh max-h-dvh w-screen max-w-none overflow-y-auto p-4 sm:h-auto sm:max-h-[90vh] sm:w-[min(56rem,95vw)] sm:rounded-3xl backdrop:bg-black/50">
      <button type="button" onClick={() => dialog.current?.close()} className="ml-auto block rounded-full border border-[#dfe6df] px-3 py-1.5 text-xs font-bold">Close</button>
      {children}
    </dialog>
  </>;
}
