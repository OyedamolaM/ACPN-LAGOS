import Link from 'next/link';
import {Site} from '@/components/site-chrome';
import {createSupabaseServerClient} from '@/lib/supabase/server';
import {EventCard,type PublicEvent} from '@/components/events/event-card';
export const dynamic='force-dynamic';
const categories=[['','All events'],['meeting','Meetings'],['mcpd','CPD'],['cec','Conferences'],['other','Other events']];
export default async function EventsPage({searchParams}:{searchParams:Promise<{type?:string}>}){
  const {type=''}=await searchParams;const {data,error}=await (await createSupabaseServerClient()).rpc('public_events');
  const events=((data??[]) as PublicEvent[]).filter(event=>!type||event.event_type===type);
  return <Site><section className="bg-[#f7faf9] px-5 py-12 sm:py-16"><div className="mx-auto max-w-6xl"><h1 className="text-3xl font-extrabold">Events & CPD</h1><p className="mt-3 text-sm leading-6 text-[#68756e]">Chapter meetings, conferences and continuing professional development.</p><nav aria-label="Event categories" className="mt-6 flex flex-wrap gap-2">{categories.map(([key,label])=><Link key={key} href={key?`/events?type=${key}`:'/events'} aria-current={type===key?'page':undefined} className={`rounded-full border px-4 py-2 text-sm font-semibold ${type===key?'border-[#126b4a] bg-[#126b4a] text-white':'border-[#dfe6df] bg-white text-[#126b4a]'}`}>{label}</Link>)}</nav>{error?<p role="alert" className="mt-6 rounded-xl bg-[#fff5f1] p-4 text-[#9f422e]">Events could not be loaded. Try again later.</p>:events.length?<div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{events.map(event=><EventCard key={event.id} event={event}/>)}</div>:<p className="mt-8 text-[#68756e]">No events in this category yet.</p>}<Link href="/events/cec-2026" className="mt-8 inline-block text-sm font-bold text-[#126b4a] underline">CEC 2026 conference archive</Link></div></section></Site>;
}
