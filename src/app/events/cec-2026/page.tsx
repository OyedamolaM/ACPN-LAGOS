import Link from "next/link";
import { CecRegistrationModal } from "@/components/events/cec-registration-modal";
import { Site, Heading } from "@/components/site-chrome";
import { gallery, photo } from "@/lib/site";
export default function Cec2026() {
  return <Site>
    <section style={{ backgroundImage: `url(${photo("0926")})` }} className="bg-cover bg-center text-white"><div className="bg-[#062c1f]/75 px-5 py-24 text-center"><h1 className="text-4xl font-extrabold">ACPN Lagos CEC 2026</h1><p className="mt-3">Looking back at our Continuing Education Conference</p></div></section>
    <section className="mx-auto max-w-4xl px-5 py-14"><Heading title="About the conference" /><p>The CEC 2026 theme, dates, venue, speakers and highlights will be added here.</p></section>
    <section className="mx-auto max-w-7xl px-5 pb-16"><Heading title="Gallery" /><div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{gallery.map((g) => <a key={g.src} href={g.src} target="_blank" rel="noreferrer"><img src={g.src} alt={g.alt} loading="lazy" className="aspect-[4/3] w-full rounded-xl object-cover object-top" /></a>)}</div></section>
    <section className="bg-[#0b4933] px-5 py-16 text-center text-white"><h2 className="text-3xl font-extrabold">Join us at CEC 2027</h2><p className="mt-3">March 16–18, 2027 · 10 Degrees Events Centre, Oregun</p><div className="mt-6 flex flex-wrap justify-center gap-3"><CecRegistrationModal label="Register for 2027"/><Link href="/conference" className="rounded-full border border-white px-6 py-3 font-bold">Conference details</Link></div></section>
  </Site>;
}
