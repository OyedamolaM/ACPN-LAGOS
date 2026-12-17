import Link from "next/link";
import type { EventSurveyStage } from "@/lib/survey-availability";

export function SurveyUnavailable({ stage }: { stage: EventSurveyStage }) {
  return <main className="grid min-h-screen place-items-center px-5 py-12"><div className="w-full max-w-lg rounded-3xl border border-[#e4e9e1] bg-white p-8 text-center shadow-sm"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos · CEC 2027</p><h1 className="mt-3 text-2xl font-extrabold">This survey is not available right now</h1><p className="mt-3 text-sm leading-6 text-[#68756e]">{stage === "during" ? "The during-conference survey is available March 16–18, 2027." : "The post-conference survey opens March 19, 2027."}</p><Link href="/" className="mt-6 inline-block rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white">Back to feedback</Link></div></main>;
}
