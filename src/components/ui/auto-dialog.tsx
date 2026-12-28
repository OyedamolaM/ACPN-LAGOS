"use client";
import { ReactNode, useEffect, useRef } from "react";

// A popup that is open for as long as it is rendered. Esc and Close call onClose.
export function AutoDialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} aria-label={label} onClose={onClose} className="m-auto h-dvh max-h-dvh w-screen max-w-none overflow-y-auto p-5 text-left backdrop:bg-black/50 sm:h-auto sm:max-h-[90vh] sm:w-[36rem] sm:rounded-3xl">
    <button type="button" className="mb-3 ml-auto block text-sm underline" onClick={onClose}>Close</button>
    {children}
  </dialog>;
}
