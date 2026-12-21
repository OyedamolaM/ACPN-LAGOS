import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  HeartPulse,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { AcpnLogo } from "@/components/acpn-logo";
import { AnnouncementCard } from "@/components/announcements/announcement-card";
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
export default async function HomePage() {
  const notices = await getPublicAnnouncements();
  return (
    <main className="min-h-screen bg-[#fbfaf6] text-[#17231d]">
      <div className="bg-[#0b4933] px-4 py-2 text-center text-xs font-semibold tracking-wide text-white sm:text-sm">
        ACPN Lagos Continuing Education Conference · March 16–18, 2027
        <Link href="/conference" className="ml-2 inline-flex items-center gap-1 font-bold text-[#e5f2aa] underline underline-offset-4">
          Conference details <ArrowRight size={13} />
        </Link>
      </div>

      <header className="border-b border-[#e7e8df] bg-white">
        <div className="mx-auto flex min-h-[84px] max-w-7xl items-center justify-between gap-5 px-5 sm:px-8">
          <Link href="/" aria-label="ACPN Lagos home" className="flex shrink-0 items-center gap-3">
            <AcpnLogo />
            <span className="leading-tight">
              <span className="block text-xs font-bold uppercase tracking-[.17em] text-[#126b4a]">ACPN Lagos</span>
              <span className="mt-1 block text-sm font-semibold text-[#25352c]">Community Pharmacists</span>
            </span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-7 text-sm font-semibold text-[#59665e] lg:flex">
            <a href="#about" className="transition hover:text-[#126b4a]">About us</a>
            <a href="#our-work" className="transition hover:text-[#126b4a]">Our work</a>
            <Link href="/announcements" className="transition hover:text-[#126b4a]">News & notices</Link>
            <Link href="/conference" className="transition hover:text-[#126b4a]">CEC 2027</Link>
            <Link href="/conference/surveys" className="transition hover:text-[#126b4a]">Conference survey</Link>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/member/register" className="hidden rounded-full px-4 py-2.5 text-sm font-bold text-[#126b4a] transition hover:bg-[#edf5ec] sm:inline-flex">
              Join as a member
            </Link>
            <Link href="/member/login" className="inline-flex items-center gap-2 rounded-full bg-[#126b4a] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0b4933] sm:px-5">
              Member area <ArrowRight size={15} />
            </Link>
          </div>
        </div>
        <nav aria-label="Mobile navigation" className="flex gap-5 overflow-x-auto border-t border-[#f0f0eb] px-5 py-3 text-xs font-semibold text-[#59665e] lg:hidden sm:px-8">
          <a href="#about" className="shrink-0">About us</a>
          <a href="#our-work" className="shrink-0">Our work</a>
          <Link href="/announcements" className="shrink-0">News & notices</Link>
          <Link href="/conference" className="shrink-0">CEC 2027</Link>
          <Link href="/conference/surveys" className="shrink-0">Conference survey</Link>
        </nav>
      </header>

      <section className="relative isolate overflow-hidden bg-[#0a3c2b] text-white">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_78%_42%,rgba(143,181,83,.34),transparent_36%),linear-gradient(120deg,#082f22_0%,#0b4933_55%,#175638_100%)]" />
        <div aria-hidden="true" className="absolute -right-36 top-8 -z-10 h-[520px] w-[520px] rounded-full border border-white/10 sm:right-[-7rem]" />
        <div aria-hidden="true" className="absolute -right-16 top-28 -z-10 h-[340px] w-[340px] rounded-full border border-white/10" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.1fr_.9fr] lg:py-28">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.2em] text-[#d8ee9a]">Association of Community Pharmacists of Nigeria · Lagos State</p>
            <h1 className="mt-6 max-w-3xl text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">Advancing community pharmacy. <span className="text-[#d8ee9a]">Improving lives.</span></h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-white/78 sm:text-lg sm:leading-8">We bring community pharmacists together to strengthen professional practice, support better patient care and contribute to healthier communities across Lagos State.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <a href="#about" className="inline-flex items-center gap-2 rounded-full bg-[#d8ee9a] px-6 py-3.5 font-bold text-[#123e2d] transition hover:bg-[#e7f5c2]">Discover ACPN Lagos <ArrowRight size={17} /></a>
              <Link href="/conference" className="rounded-full border border-white/35 px-6 py-3.5 font-bold text-white transition hover:bg-white/10">Explore CEC 2027</Link>
            </div>
          </div>

          <Link href="/conference" className="group relative overflow-hidden rounded-[28px] border border-white/20 bg-white/[.08] p-6 shadow-2xl backdrop-blur-sm transition hover:bg-white/[.12] sm:p-8">
            <div aria-hidden="true" className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-[#d8ee9a]/10 blur-2xl" />
            <div className="relative flex items-center justify-between gap-4"><span className="text-xs font-bold uppercase tracking-[.17em] text-[#d8ee9a]">Save the dates</span><CalendarDays className="text-[#d8ee9a]" size={23} /></div>
            <h2 className="relative mt-6 text-2xl font-bold sm:text-3xl">ACPN Lagos CEC 2027</h2>
            <p className="relative mt-4 text-sm font-semibold leading-6 text-[#e5f2aa]">Innovate, Lead, Grow: Building a Profitable and Patient-Centred Pharmacy in a Digital Age</p>
            <div className="relative mt-7 grid gap-4 border-t border-white/15 pt-6 text-sm sm:grid-cols-2">
              <div><p className="text-xs font-bold uppercase tracking-wider text-white/55">Dates</p><p className="mt-1 font-semibold">March 16–18, 2027</p></div>
              <div><p className="text-xs font-bold uppercase tracking-wider text-white/55">Venue</p><p className="mt-1 font-semibold">10 Degrees Events Centre, Oregun</p></div>
            </div>
            <span className="relative mt-7 inline-flex items-center gap-2 text-sm font-bold text-[#d8ee9a]">Conference information <ArrowRight size={16} className="transition group-hover:translate-x-1" /></span>
          </Link>
        </div>
      </section>

      <section id="about" className="scroll-mt-8 px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[.72fr_1.28fr] lg:gap-20">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#126b4a]">Who we are</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">A voice for community pharmacy in Lagos.</h2>
          </div>
          <div className="max-w-3xl">
            <p className="text-base leading-8 text-[#59665e]">The Association of Community Pharmacists of Nigeria, Lagos State, represents pharmacists serving people and communities through pharmacy practice. We work to strengthen the profession, encourage continuing education and support the contribution of community pharmacists to public health.</p>
            <Link href="/member/register" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#126b4a] hover:underline">Member access and registration <ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>

      <section id="our-work" className="scroll-mt-8 border-y border-[#e7e8df] bg-white px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#126b4a]">Our work</p><h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Supporting pharmacists and the communities they serve.</h2></div>
          <div className="mt-9 grid gap-4 md:grid-cols-3">
            {priorities.map(({ icon: Icon, title, description }, index) => <article key={title} className="rounded-3xl border border-[#e7e8df] bg-[#fbfaf6] p-6 sm:p-7"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#eaf2e5] text-[#126b4a]"><Icon size={22} /></span><p className="mt-6 text-xs font-bold text-[#8a987d]">0{index + 1}</p><h3 className="mt-2 text-lg font-bold">{title}</h3><p className="mt-2 text-sm leading-6 text-[#68756e]">{description}</p></article>)}
          </div>
        </div>
      </section>

      <section className="bg-[#f3f4ed] px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-7xl"><div className="flex flex-wrap items-end justify-between gap-5"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#126b4a]">From ACPN Lagos</p><h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">News and notices</h2></div><Link href="/announcements" className="inline-flex items-center gap-2 text-sm font-bold text-[#126b4a] hover:underline">View all updates <ArrowRight size={16}/></Link></div>
          {notices.failed ? <p className="mt-7 rounded-2xl bg-white p-5 text-sm text-[#68756e]">Updates are temporarily unavailable. Please check back later.</p> : notices.items.length ? <div className="mt-8 grid gap-4 md:grid-cols-3">{notices.items.map(notice=><AnnouncementCard key={notice.id} notice={notice}/>)}</div> : <p className="mt-7 rounded-2xl bg-white p-5 text-sm text-[#68756e]">There are no published notices yet.</p>}
        </div>
      </section>

      <section className="px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-8 rounded-[28px] bg-[#eef3e8] p-6 sm:p-9 lg:grid-cols-[1fr_auto] lg:p-12">
          <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#126b4a]">Help shape the conference</p><h2 className="mt-3 max-w-2xl text-2xl font-extrabold sm:text-3xl">Tell us what would make CEC 2027 more valuable for you.</h2><p className="mt-3 max-w-2xl text-sm leading-6 text-[#5d6c60]">Share your experience at CEC 2026 and your ideas for the next conference.</p></div>
          <Link href="/conference/surveys" className="inline-flex items-center justify-center gap-2 rounded-full bg-[#126b4a] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#0b4933]">Open conference survey <ArrowRight size={16} /></Link>
        </div>
      </section>

      <section className="border-t border-[#e7e8df] bg-[#f3f4ed] px-5 py-12 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#126b4a]">For ACPN Lagos members</p><h2 className="mt-2 text-xl font-extrabold">Your member services are in the secure member area.</h2><p className="mt-2 text-sm text-[#68756e]">Sign in to access your profile and available chapter services.</p></div>
          <Link href="/member/login" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-[#126b4a]/25 bg-white px-5 py-3 text-sm font-bold text-[#126b4a] transition hover:bg-[#edf5ec]">Member sign in <ArrowRight size={16} /></Link>
        </div>
      </section>

      <footer className="bg-[#0b3325] px-5 py-9 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3"><AcpnLogo /><div><p className="text-sm font-bold">ACPN Lagos State</p><p className="mt-1 text-xs text-white/65">Association of Community Pharmacists of Nigeria</p></div></div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-white/75"><Link href="/conference">CEC 2027</Link><Link href="/conference/surveys">Conference survey</Link><Link href="/member/login">Member sign in</Link></div>
          <p className="text-xs text-white/55">© {new Date().getFullYear()} ACPN Lagos State</p>
        </div>
      </footer>
    </main>
  );
}
