import Link from "next/link";
import { MemberProgrammeReport } from "@/components/admin/member-programme-report";
import { requireAdmin } from "@/lib/auth";

export const dynamic="force-dynamic";

export default async function AdminProgrammesPage(){
  await requireAdmin();
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl"><Link href="/admin" className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos administration</Link><h1 className="mt-2 text-3xl font-extrabold">Schemes and programmes</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#68756e]">Filter member affiliations by scheme, programme, zone, LGA, LCDA and verification status. Review records and export the matching set to CSV.</p><div className="mt-7"><MemberProgrammeReport/></div></div></main>;
}
