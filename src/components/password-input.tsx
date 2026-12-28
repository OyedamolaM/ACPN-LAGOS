"use client";

import { useId, useState, type InputHTMLAttributes } from "react";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  visibilityLabel?: string;
};

export function PasswordInput({ id, className = "", visibilityLabel = "password", disabled, ...props }: PasswordInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  return <span className="relative mt-2 block">
    <input {...props} id={inputId} disabled={disabled} type={visible ? "text" : "password"} className={`${className.replace(/\bmt-2\b/g, "").replace(/\bpx-4\b/g, "pl-4")} pr-20`}/>
    <button type="button" disabled={disabled} aria-controls={inputId} aria-label={`${visible ? "Hide" : "Show"} ${visibilityLabel}`} aria-pressed={visible} onClick={() => setVisible(current => !current)} className="absolute inset-y-0 right-1 my-auto min-h-11 min-w-16 rounded-lg px-3 text-xs font-bold text-[#126b4a] hover:bg-[#edf5ec] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#126b4a] disabled:opacity-50">{visible ? "Hide" : "Show"}</button>
  </span>;
}
