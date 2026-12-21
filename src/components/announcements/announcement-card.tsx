import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { announcementDate, type PublicAnnouncement } from "@/lib/announcements";

export function AnnouncementCard({ notice }: { notice: PublicAnnouncement }) {
  return <article className="flex h-full flex-col rounded-3xl border border-[#e7e8df] bg-white p-6 sm:p-7">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold"><span className="text-[#126b4a]">{notice.category}</span><time className="text-[#7a877e]" dateTime={notice.published_at}>{announcementDate(notice.published_at)}</time></div>
    <h3 className="mt-4 text-lg font-extrabold text-[#17231d]"><Link href={`/announcements/${notice.id}`} className="hover:text-[#126b4a]">{notice.title}</Link></h3>
    <p className="mt-3 flex-1 text-sm leading-6 text-[#68756e]">{notice.summary}</p>
    <Link href={`/announcements/${notice.id}`} className="mt-5 inline-flex items-center gap-2 self-start text-sm font-bold text-[#126b4a] hover:underline">Read update <ArrowRight size={15}/></Link>
  </article>;
}
