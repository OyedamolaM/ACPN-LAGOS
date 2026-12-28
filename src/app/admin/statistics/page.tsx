import Link from "next/link";
import {MemberStatistics} from "@/components/admin/member-statistics";
import {requireAdmin} from "@/lib/auth";
export const dynamic="force-dynamic";
export default async function MemberStatisticsPage(){await requireAdmin();return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl"><Link href="/admin" className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos administration</Link><h1 className="mt-2 text-3xl font-extrabold">Membership statistics</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#68756e]">Live membership, dues and attendance summaries. Values refresh automatically from the portal database.</p><div className="mt-7"><MemberStatistics/></div></div></main>}
