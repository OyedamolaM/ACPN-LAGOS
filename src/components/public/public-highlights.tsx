import Link from "next/link";
import { Heading } from "@/components/site-chrome";
import { EventCard, type PublicEvent } from "@/components/events/event-card";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Job = { id: string; title: string; pharmacy_name: string; zone: string; job_type: string; closing_date: string };
type Product = { id: string; title: string; image_url: string; details: string; price_kobo: number | null };

export async function PublicHighlights() {
  const results = await Promise.allSettled(["public_events", "public_jobs", "market_listings"].map(async name => {
    const client = await createSupabaseServerClient();
    const result = await client.rpc(name);
    if (result.error) throw result.error;
    return result.data ?? [];
  }));
  const events = results[0].status === "fulfilled" ? results[0].value as PublicEvent[] : [];
  const jobs = results[1].status === "fulfilled" ? results[1].value as Job[] : [];
  const products = results[2].status === "fulfilled" ? results[2].value as Product[] : [];
  return <>
    <section className="mx-auto max-w-7xl px-5 py-16"><Heading title="Events & CPD" href="/events" more="View all events"/>
      {events.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{events.slice(0, 3).map(event => <EventCard key={event.id} event={event}/>)}</div> : <p>{results[0].status === "rejected" ? "Events are temporarily unavailable." : "No events published yet."}</p>}
    </section>
    <section className="bg-[#edf5ec] px-5 py-16"><div className="mx-auto max-w-7xl"><Heading title="Pharmacy jobs" href="/jobs" more="View all vacancies"/>
      {jobs.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{jobs.slice(0, 3).map(job => <article key={job.id} className="flex flex-col rounded-2xl border border-[#dfe6df] bg-white p-6"><p className="text-xs font-bold uppercase text-[#126b4a]">{job.job_type.replaceAll("_", " ")}</p><h3 className="mt-3 text-xl font-extrabold">{job.title}</h3><p className="mt-3 text-sm">{job.pharmacy_name}</p><p className="mt-2 text-sm text-[#68756e]">{job.zone} · Closes {job.closing_date}</p><Link href={`/jobs#job-${job.id}`} className="mt-auto pt-6 font-bold text-[#126b4a] underline">View details</Link></article>)}</div> : <p>{results[1].status === "rejected" ? "Vacancies are temporarily unavailable." : "No open vacancies right now."}</p>}
    </div></section>
    <section className="mx-auto max-w-7xl px-5 py-16"><Heading title="Market & products" href="/market" more="Browse products"/>
      {products.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{products.slice(0, 3).map(product => <article key={product.id} className="flex flex-col overflow-hidden rounded-2xl border border-[#dfe6df] bg-white">{product.image_url && <img src={product.image_url} alt={product.title} loading="lazy" className="h-56 w-full bg-white object-contain"/>}<div className="p-6"><h3 className="text-xl font-extrabold">{product.title}</h3><p className="mt-3 line-clamp-3 text-sm leading-6 text-[#68756e]">{product.details}</p><p className="mt-3 font-bold">{product.price_kobo === null ? "Price on request" : new Intl.NumberFormat("en-NG", {style: "currency", currency: "NGN"}).format(product.price_kobo / 100)}</p><Link href={`/market#product-${product.id}`} className="mt-5 inline-block font-bold text-[#126b4a] underline">View product</Link></div></article>)}</div> : <p>{results[2].status === "rejected" ? "Products are temporarily unavailable." : "No approved products published yet."}</p>}
    </section>
  </>;
}
