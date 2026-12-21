import Link from "next/link";
import {PremisesReports} from "@/components/admin/premises-reports";
import {requireAdmin} from "@/lib/auth";
export const dynamic="force-dynamic";
export default async function PremisesReportsPage(){await requireAdmin();return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-5xl"><Link href="/admin" className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos administration</Link><h1 className="mt-2 text-3xl font-extrabold">Premises reports</h1><p className="mt-2 text-sm text-[#68756e]">Investigate reports submitted anonymously by the public.</p><div className="mt-6"><PremisesReports/></div></div></main>}
