"use client";

import { useId, useState } from "react";
import { parseBirthDate, todayInLagos } from "@/lib/birth-date";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function BirthDateInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const [parts, setParts] = useState(() => {
    const [year = "", month = "", day = ""] = value.split("-");
    return { day, month, year };
  });
  const { error } = parseBirthDate(parts.day, parts.month, parts.year, todayInLagos());
  function update(key: keyof typeof parts, value: string) {
    const next = { ...parts, [key]: value };
    setParts(next);
    onChange(parseBirthDate(next.day, next.month, next.year, todayInLagos()).value);
  }
  const inputClass = "mt-2 block w-full min-w-0 rounded-xl border border-[#dfe6df] bg-white px-3 py-3 font-normal outline-none focus:border-[#65a180] focus:ring-2 focus:ring-[#e5f0e5]";
  return <fieldset className="min-w-0 sm:col-span-2" aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}>
    <legend className="text-sm font-semibold">Date of birth<span className="ml-1 text-[#c75238]">*</span></legend>
    <div className="mt-2 grid grid-cols-[.7fr_1.4fr_1fr] gap-3">
      <label className="min-w-0 text-xs font-semibold text-[#68756e]">Day<input required inputMode="numeric" autoComplete="bday-day" pattern="[0-9]{1,2}" maxLength={2} placeholder="15" value={parts.day} onChange={event => update("day", event.target.value.replace(/\D/g, "").slice(0, 2))} className={inputClass}/></label>
      <label className="min-w-0 text-xs font-semibold text-[#68756e]">Month<select required autoComplete="bday-month" value={parts.month} onChange={event => update("month", event.target.value)} className={inputClass}><option value="">Month</option>{months.map((month, index) => <option key={month} value={String(index + 1).padStart(2, "0")}>{month}</option>)}</select></label>
      <label className="min-w-0 text-xs font-semibold text-[#68756e]">Year<input required inputMode="numeric" autoComplete="bday-year" pattern="[0-9]{4}" maxLength={4} placeholder="1976" value={parts.year} onChange={event => update("year", event.target.value.replace(/\D/g, "").slice(0, 4))} ref={element => { element?.setCustomValidity(error); }} aria-invalid={error ? true : undefined} className={inputClass}/></label>
    </div>
    {error && <p id={`${id}-error`} role="alert" className="mt-2 text-xs text-[#9f422e]">{error}</p>}
  </fieldset>;
}
