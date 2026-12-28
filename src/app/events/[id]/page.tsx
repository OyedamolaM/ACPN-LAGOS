import Link from 'next/link';
import {notFound} from 'next/navigation';
import {CalendarDays,Clock,MapPin} from 'lucide-react';
import {Site} from '@/components/site-chrome';
import {createSupabaseServerClient} from '@/lib/supabase/server';
import {PhotoGallery} from '@/components/media/photo-gallery';
import {Comments} from '@/components/public/extras';
import type {PublicEvent} from '@/components/events/event-card';
export const dynamic='force-dynamic';
export default async function EventPage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;const {data,error}=await (await createSupabaseServerClient()).rpc('public_events');
  if(error)return <Site><p role="alert" className="mx-auto max-w-3xl px-5 py-12 text-[#9f422e]">This event could not be loaded. Try again later.</p></Site>;
  const event=((data??[]) as PublicEvent[]).find(item=>item.id===id);if(!event)notFound();
  return <Site><article className="mx-auto max-w-3xl px-5 py-10"><Link href="/events" className="text-sm font-bold text-[#126b4a]">Back to all events</Link><PhotoGallery images={event.images} title={event.title}/><p className="mt-8 inline-block rounded bg-[#e8f2ed] px-2 py-1 text-xs font-bold uppercase text-[#126b4a]">{event.event_type==='mcpd'?'CPD':event.event_type}</p><h1 className="mt-4 text-3xl font-extrabold uppercase leading-tight sm:text-4xl">{event.title}</h1><div className="mt-5 flex flex-wrap gap-5 text-sm text-[#526653]"><span className="inline-flex items-center gap-2"><CalendarDays size={16}/>{new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeZone:'Africa/Lagos'}).format(new Date(event.starts_at))}</span><span className="inline-flex items-center gap-2"><Clock size={16}/>{new Intl.DateTimeFormat('en-NG',{timeStyle:'short',timeZone:'Africa/Lagos'}).format(new Date(event.starts_at))}</span><span className="inline-flex items-center gap-2"><MapPin size={16}/>{event.venue||'Online'}</span></div><p className="mt-8 whitespace-pre-line leading-8 text-[#526653]">{event.description}</p><Comments eventId={event.id}/></article></Site>;
}
