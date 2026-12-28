import Link from "next/link";
import {UpcomingBirthdays} from "@/components/admin/upcoming-birthdays";
import {requireAdmin} from "@/lib/auth";
export const dynamic="force-dynamic";
export default async function BirthdaysPage(){await requireAdmin();return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-4xl"><Link href="/admin" className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos administration</Link><h1 className="mt-2 text-3xl font-extrabold">Member birthdays</h1><p className="mt-2 text-sm text-[#68756e]">Private admin view of birthdays for active members in the next 30 days.</p><UpcomingBirthdays/></div></main>}