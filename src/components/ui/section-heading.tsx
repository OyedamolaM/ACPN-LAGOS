import type { ReactNode } from "react";

export function SectionHeading({ number, title, detail }: { number: string; title: string; detail: ReactNode }) {
  return <div className="mb-7 flex gap-4"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e9f1de] text-sm font-bold text-[#126b4a]">{number}</span><div><h2 className="text-xl font-bold tracking-tight text-[#18251f]">{title}</h2><p className="mt-1 text-sm leading-6 text-[#68756e]">{detail}</p></div></div>;
}
