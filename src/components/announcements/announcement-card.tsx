import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AcpnLogo } from "@/components/acpn-logo";
import { announcementDate, type PublicAnnouncement } from "@/lib/announcements";

export function AnnouncementCard({ notice }: { notice: PublicAnnouncement }) {
  const href = `/announcements/${notice.id}`;
  return <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#e7e8df] bg-white">
    <div className="relative aspect-[3/2] border-b border-[#e7e8df]">
      {notice.image_url
        ? <img src={notice.image_url} alt="" loading="lazy" className="h-full w-full object-contain" />
        : <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#0b4933] text-white"><AcpnLogo /><p className="text-2xl font-extrabold">ACPN Lagos</p><p className="text-xs font-semibold">Official update</p></div>}
      <span className="absolute left-4 top-4 rounded-full bg-white/90 px-4 py-1.5 text-xs font-bold uppercase text-[#0b4933]">{notice.category}</span>
    </div>
    <div className="flex flex-1 flex-col p-6">
      <time className="text-sm text-[#68756e]" dateTime={notice.published_at}>{announcementDate(notice.published_at)}</time>
      <h3 className="mt-3 text-lg font-extrabold uppercase text-[#17231d]"><Link href={href}>{notice.title}</Link></h3>
      {notice.author_name && <p className="mt-2 text-sm text-[#68756e]">By {notice.author_name}</p>}
      <p className="mt-3 line-clamp-5 text-sm leading-6 text-[#68756e]">{notice.summary}</p>
      <Link href={href} className="mt-auto inline-flex items-center gap-2 pt-5 text-sm font-bold text-[#126b4a]">Read article <ArrowRight size={15} /></Link>
    </div>
  </article>;
}
