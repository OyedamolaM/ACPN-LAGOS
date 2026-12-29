import Link from "next/link";
import type { ReactNode } from "react";
import { AcpnLogo } from "@/components/acpn-logo";
import { contact } from "@/lib/site";

const links = [["/", "Home"], ["/about", "About"], ["/executives", "Executives"], ["/announcements", "News"], ["/events", "Events & CPD"], ["/jobs", "Jobs"], ["/market", "Market"], ["/member/directory", "Members"], ["/#contact", "Contact"]];
const nav = links.map(([href, label]) => <Link key={label} href={href} className="py-2 font-semibold hover:text-[#126b4a]">{label}</Link>);

export function Site({ children }: { children: ReactNode }) {
  return <div className="bg-[#fbfaf6] text-[#17231d]">
    <header className="sticky top-0 z-30 border-b border-[#e7e8df] bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3">
        <Link href="/" className="flex items-center gap-3 font-extrabold text-[#0b4933]"><AcpnLogo />ACPN Lagos</Link>
        <nav aria-label="Main" className="hidden gap-4 text-sm xl:flex">{nav}</nav>
        <div className="flex items-center gap-3 text-sm font-bold">
          <Link href="/member/login">Sign in</Link>
          <Link href="/member/register" className="hidden rounded-full bg-[#0b4933] px-4 py-2 text-white sm:block">Register afresh</Link>
          <details className="xl:hidden"><summary aria-label="Menu" className="cursor-pointer list-none text-2xl">☰</summary><nav className="absolute inset-x-0 top-full flex flex-col border-b bg-white px-5 py-3">{nav}<Link href="/member/register" className="py-2">Register afresh</Link></nav></details>
        </div>
      </div>
    </header>
    <main>{children}</main>
    <footer id="contact" className="bg-[#062c1f] px-5 py-12 text-white">
      <div className="mx-auto grid max-w-7xl gap-8 sm:grid-cols-3">
        <div><p className="font-extrabold">ACPN Lagos State</p><p className="mt-2 text-sm text-white/70">Association of Community Pharmacists of Nigeria</p></div>
        <div className="flex flex-col gap-2 text-sm"><Link href="/about">About</Link><Link href="/executives">Executives</Link><Link href="/events/cec-2026">CEC 2026</Link><Link href="/report-premises">Report a premises</Link></div>
        <div className="text-sm text-white/70"><p className="font-bold text-white">Contact</p><p className="mt-2">{contact.address}</p><p>{contact.phone}</p><p>{contact.email}</p></div>
      </div>
    </footer>
  </div>;
}

export function Heading({ title, href, more }: { title: string; href?: string; more?: string }) {
  return <div className="mb-8 flex flex-wrap items-end justify-between gap-3"><h2 className="text-3xl font-extrabold">{title}</h2>{href && <Link href={href} className="font-bold text-[#126b4a]">{more}</Link>}</div>;
}

export function People({ list }: { list: { role: string; name: string; photo: string }[] }) {
  return <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{list.map((p) => <article key={p.role} className="overflow-hidden rounded-2xl border border-[#e4e9e1] bg-white"><img src={p.photo} alt="" loading="lazy" className="aspect-square w-full object-cover object-top" /><div className="p-4"><h3 className="font-bold">{p.name}</h3><p className="text-sm text-[#68756e]">{p.role}</p></div></article>)}</div>;
}
