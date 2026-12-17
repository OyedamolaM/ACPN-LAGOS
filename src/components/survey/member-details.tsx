import type { MemberDetails } from "@/lib/survey";

export function MemberDetailsFields({ value, onChange }: { value: MemberDetails; onChange: (value: MemberDetails) => void }) {
  return <div className="grid gap-4 sm:grid-cols-2">{([["full_name","Full name","text","name",150],["email","Email address","email","email",254],["phone","Phone number","tel","tel",30],["premise","Pharmacy premises","text","organization",200],["zone","Zone","text","off",120]] as const).map(([key,label,type,autoComplete,max])=><label key={key} className="block text-sm font-semibold">{label} <span className="text-[#c75238]">*</span><input required type={type} autoComplete={autoComplete} maxLength={max} value={value[key]} onChange={event=>onChange({...value,[key]:event.target.value})} className="mt-2 block w-full rounded-xl border border-[#e4e9e1] px-4 py-3 font-normal outline-none focus:border-[#65a180]"/></label>)}</div>;
}
