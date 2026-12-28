import Link from "next/link";
import { notFound } from "next/navigation";
import { AcpnLogo } from "@/components/acpn-logo";
import { announcementDate, getPublicAnnouncement } from "@/lib/announcements";

export const dynamic = "force-dynamic";
export default async function AnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { item, failed } = await getPublicAnnouncement((await params).id);
  if (!item && !failed) notFound();
  return <main className="min-h-screen bg-[#fbfaf6] text-[#17231d]"><header className="border-b border-[#e7e8df] bg-white"><div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-3 sm:px-8"><Link href="/" className="flex items-center gap-3"><AcpnLogo/><span className="text-sm font-bold text-[#126b4a]">ACPN Lagos</span></Link><Link href="/announcements" className="text-sm font-semibold text-[#126b4a]">All notices</Link></div></header><article className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16">{failed ? <p role="alert" className="rounded-2xl border border-[#f0d1c7] bg-white p-5 text-sm text-[#9f422e]">This notice is temporarily unavailable. Please try again later.</p> : item && <>{item.image_url && <img src={item.image_url} alt="" className="mb-8 max-h-[32rem] w-full rounded-2xl border border-[#e7e8df] bg-white object-contain"/>}<p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">{item.category} · <time dateTime={item.published_at}>{announcementDate(item.published_at)}</time>{item.author_name && ` · ${item.author_name}`}</p><h1 className="mt-4 text-3xl font-extrabold uppercase leading-tight sm:text-4xl">{item.title}</h1><p className="mt-5 text-lg leading-8 text-[#68756e]">{item.summary}</p><div className="mt-9 whitespace-pre-wrap border-t border-[#e7e8df] pt-8 text-base leading-8 text-[#35483b]">{item.body}</div></>}</article></main>;
}
