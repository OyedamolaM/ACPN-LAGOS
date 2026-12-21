import Link from "next/link";
import {JobReview} from "@/components/admin/job-review";
import {requireAdmin} from "@/lib/auth";
export const dynamic="force-dynamic";
export default async function AdminJobsPage(){await requireAdmin();return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-5xl"><Link href="/admin" className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos administration</Link><h1 className="mt-2 text-3xl font-extrabold">Job vacancies</h1><p className="mt-2 text-sm text-[#68756e]">Moderate member-submitted vacancies.</p><div className="mt-6"><JobReview/></div></div></main>}
