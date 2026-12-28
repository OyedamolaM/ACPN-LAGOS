import Link from "next/link";
import { AcpnLogo } from "@/components/acpn-logo";
import { AnnouncementCard } from "@/components/announcements/announcement-card";
import { getPublicAnnouncements } from "@/lib/announcements";

export const dynamic = "force-dynamic";
export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const raw = Number((await searchParams).page ?? "1");
  const page = Number.isSafeInteger(raw) && raw > 0 && raw <= 10000 ? raw : 1;
  const { items, failed } = await getPublicAnnouncements((page - 1) * 12, 13);
  const hasNext = items.length > 12;
  return <main className="min-h-screen bg-[#fbfaf6] text-[#17231d]">
    <header className="border-b border-[#e7e8df] bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 sm:px-8"><Link href="/" className="flex items-center gap-3"><AcpnLogo/><span className="text-sm font-bold text-[#126b4a]">ACPN Lagos</span></Link><Link href="/" className="text-sm font-semibold text-[#126b4a]">Home</Link></div></header>
    <section className="bg-[#0b4933] px-5 py-14 text-white sm:px-8"><div className="mx-auto max-w-7xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#d8ee9a]">From ACPN Lagos</p><h1 className="mt-3 text-4xl font-extrabold">News and notices</h1><p className="mt-3 max-w-xl text-sm leading-6 text-white/75">Read the latest announcements and public notices from the association.</p></div></section>
    <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8">{failed ? <p role="alert" className="rounded-2xl border border-[#f0d1c7] bg-white p-5 text-sm text-[#9f422e]">News and notices are temporarily unavailable. Please try again later.</p> : items.length ? <><div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{items.slice(0,12).map(notice=><AnnouncementCard key={notice.id} notice={notice}/>)}</div><nav aria-label="Announcement pages" className="mt-8 flex items-center gap-4 text-sm font-bold text-[#126b4a]">{page>1&&<Link href={`/announcements?page=${page-1}`} className="underline">Previous</Link>}<span className="text-[#68756e]">Page {page}</span>{hasNext&&<Link href={`/announcements?page=${page+1}`} className="underline">Next</Link>}</nav></> : <div className="rounded-2xl border border-[#e7e8df] bg-white p-6 text-sm text-[#68756e]">{page>1?<>No more notices. <Link href="/announcements" className="font-semibold text-[#126b4a] underline">Return to the first page</Link>.</>:"There are no published notices yet."}</div>}</section>
  </main>;
}
