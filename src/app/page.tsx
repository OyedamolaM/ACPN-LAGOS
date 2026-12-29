import Link from "next/link";
import { CecRegistrationModal } from "@/components/events/cec-registration-modal";
import {
  ArrowRight, Newspaper, CalendarDays, Files, Store, Building2, BriefcaseBusiness,
  HeartPulse,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { Site, Heading, People } from "@/components/site-chrome";
import { chairman, executives, gallery, photo } from "@/lib/site";
import { AnnouncementCard } from "@/components/announcements/announcement-card";
import { PublicHighlights } from "@/components/public/public-highlights";
import { getPublicAnnouncements } from "@/lib/announcements";

const priorities = [
  {
    icon: HeartPulse,
    title: "Better care in every community",
    description:
      "Championing community pharmacy as an accessible, trusted part of Nigeria’s healthcare system.",
  },
  {
    icon: UsersRound,
    title: "A stronger professional community",
    description:
      "Connecting community pharmacists across Lagos to share knowledge, experience and opportunity.",
  },
  {
    icon: ShieldCheck,
    title: "Leadership that supports practice",
    description:
      "Supporting responsible pharmacy practice and the professional growth of our members.",
  },
];

export const dynamic = "force-dynamic";

const services = [
  {icon: Newspaper, title: "News & Updates", text: "Chapter news, circulars and official announcements.", href: "/announcements"},
  {icon: CalendarDays, title: "Events & CPD", text: "Meetings, conferences and continuing professional development.", href: "/events"},
  {icon: Files, title: "Documents & Resources", text: "Published documents and useful pharmacy resources.", href: "/documents"},
  {icon: Store, title: "Market & Products", text: "Browse approved products and member offers.", href: "/market"},
  {icon: Building2, title: "Book a Hall", text: "Request a venue for meetings and professional events.", href: "/book-hall"},
  {icon: BriefcaseBusiness, title: "Pharmacy Jobs", text: "Explore approved vacancies and application details.", href: "/jobs"},
];
export default async function HomePage() {
  const notices = await getPublicAnnouncements();
  return (
    <Site>
      <section style={{ backgroundImage: `url(${photo("0975")})` }} className="bg-[#0b4933] bg-cover bg-center text-white">
        <div className="bg-[#062c1f]/75 px-5 py-28">
          <div className="mx-auto max-w-7xl">
            <h1 className="max-w-3xl text-4xl font-extrabold sm:text-6xl">Advancing community pharmacy in Lagos State</h1>
            <p className="mt-4 max-w-xl">The home of the Association of Community Pharmacists of Nigeria, Lagos State.</p>
            <div className="mt-8 flex gap-3"><Link href="/member/register" className="rounded-full bg-[#d8ee9a] px-6 py-3 font-bold text-[#0b4933]">Join ACPN Lagos</Link><Link href="/about" className="rounded-full border border-white px-6 py-3 font-bold">Learn more</Link></div>
          </div>
        </div>
      </section>
      <section aria-label="CEC 2027 registration" className="border-b border-[#dfe6df] bg-[#edf5ec] px-5 py-6"><div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 sm:flex-row sm:items-center"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">March 16-18, 2027 / Oregun, Lagos</p><h2 className="mt-2 text-xl font-extrabold">CEC 2027: Innovate, Lead, Grow</h2></div><CecRegistrationModal autoOpen className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#126b4a] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#0b4933] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#126b4a]"/></div></section>
      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[1fr_2fr]">
        <figure><img src={chairman.photo} alt="" className="w-full rounded-2xl object-cover" /><figcaption className="mt-3"><b>{chairman.name}</b><br />{chairman.title}</figcaption></figure>
        <div><h2 className="text-3xl font-extrabold">Chairman’s welcome</h2><p className="mt-4 leading-7">{chairman.message}</p></div>
      </section>
      <section id="services" className="bg-[#edf5ec] px-5 py-16 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-3xl font-extrabold">What you can do here</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{services.map(({icon: Icon, title, text, href}) => <Link key={href} href={href} className="group flex min-h-64 flex-col rounded-2xl border border-[#dfe6df] bg-white p-7 shadow-sm transition hover:border-[#126b4a] focus-visible:outline-2 focus-visible:outline-[#126b4a]"><span className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-[#0b4933] text-white"><Icon size={23}/></span><h3 className="text-xl font-extrabold">{title}</h3><p className="mt-3 text-sm leading-6 text-[#59665e]">{text}</p><span className="mt-auto inline-flex items-center gap-2 pt-6 text-sm font-bold text-[#126b4a]">Explore <ArrowRight size={16}/></span></Link>)}</div>
        </div>
      </section>

      <section id="about" className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-2">
        <div style={{ backgroundImage: `url(${photo("0908")})` }} className="min-h-72 rounded-2xl bg-[#cfdfd3] bg-cover bg-center" />
        <div>
          <h2 className="text-3xl font-extrabold">A voice for community pharmacy in Lagos</h2>
          <p className="mt-4 leading-7">We represent pharmacists serving people and communities through pharmacy practice, strengthening the profession, encouraging continuing education and supporting public health.</p>
          <ul className="mt-6 space-y-4">{priorities.map(({ icon: Icon, title, description }) => <li key={title} className="flex gap-3"><Icon className="shrink-0 text-[#126b4a]" /><div><h3 className="font-bold">{title}</h3><p className="text-sm text-[#59665e]">{description}</p></div></li>)}</ul>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16"><Heading title="Executive committee" href="/executives" more="See all executives" /><People list={executives.slice(0, 4)} /></section>
      <section className="bg-[#f3f4ed] px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-7xl"><div className="flex flex-wrap items-end justify-between gap-5"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#126b4a]">From ACPN Lagos</p><h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">News and notices</h2></div><Link href="/announcements" className="inline-flex items-center gap-2 text-sm font-bold text-[#126b4a] hover:underline">View all updates <ArrowRight size={16}/></Link></div>
          {notices.failed ? <p className="mt-7 rounded-2xl bg-white p-5 text-sm text-[#68756e]">Updates are temporarily unavailable. Please check back later.</p> : notices.items.length ? <div className="mt-8 grid gap-4 md:grid-cols-3">{notices.items.map(notice=><AnnouncementCard key={notice.id} notice={notice}/>)}</div> : <p className="mt-7 rounded-2xl bg-white p-5 text-sm text-[#68756e]">There are no published notices yet.</p>}
        </div>
      </section>

      <PublicHighlights />
      <section className="mx-auto max-w-7xl px-5 py-16">
        <Heading title="Continuing Education Conference 2026" href="/events/cec-2026" more="View the full event and gallery" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{gallery.slice(0, 4).map((g) => <img key={g.src} src={g.src} alt={g.alt} loading="lazy" className="aspect-[4/3] w-full rounded-xl object-cover object-top" />)}</div>
      </section>
    </Site>
  );
}
