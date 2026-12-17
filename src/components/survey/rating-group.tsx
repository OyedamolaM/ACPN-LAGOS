"use client";

export function RatingGroup({ name, label, value, onChange }: { name: string; label: string; value: number; onChange: (value: number) => void }) {
  return <fieldset className="py-4"><legend className="mb-3 text-sm font-semibold text-[#28372f]">{label} <span className="text-[#c75238]">*</span></legend><div className="flex flex-wrap gap-2">{[1,2,3,4,5].map((n) => <label key={n} className={`cursor-pointer rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${value === n ? "border-[#126b4a] bg-[#eaf3ec] text-[#0b6041]" : "border-[#e4e9e1] bg-white text-[#68756e] hover:border-[#9cbba7]"}`}><input className="sr-only" type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} required />{n}<span className="ml-1.5 text-xs font-normal opacity-70">{["Poor","Fair","Good","Very good","Excellent"][n-1]}</span></label>)}</div></fieldset>;
}
