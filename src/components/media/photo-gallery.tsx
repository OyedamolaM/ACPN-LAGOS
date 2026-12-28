"use client";
import {useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
export function PhotoGallery({images,title}:{images:string[];title:string}){
  const [index,setIndex]=useState(0);
  const current=Math.min(index,images.length-1);
  if(!images.length)return null;
  const move=(step:number)=>setIndex((current+step+images.length)%images.length);
  return <section aria-label={`${title} photos`} aria-roledescription="carousel" className="mt-5" onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}if(e.key==='ArrowRight'){e.preventDefault();move(1);}}}>
    <div className="relative overflow-hidden rounded-2xl border border-[#dfe6df] bg-white"><img src={images[current]} alt={`${title}, photo ${current+1} of ${images.length}`} className="h-72 w-full object-contain sm:h-[30rem]"/>{images.length>1&&<><button type="button" aria-label="Previous photo" onClick={()=>move(-1)} className="absolute left-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white text-[#17231d] shadow"><ChevronLeft size={20}/></button><button type="button" aria-label="Next photo" onClick={()=>move(1)} className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white text-[#17231d] shadow"><ChevronRight size={20}/></button></>}<span aria-live="polite" className="absolute bottom-3 right-3 rounded-full bg-black/70 px-2 py-1 text-xs font-bold text-white">{current+1} / {images.length}</span></div>
    {images.length>1&&<div className="mt-3 flex flex-wrap justify-center gap-2">{images.map((url,i)=><button key={`${url}-${i}`} type="button" aria-label={`Show photo ${i+1}`} aria-pressed={current===i} onClick={()=>setIndex(i)} className={`h-2.5 w-2.5 rounded-full ${current===i?'bg-[#0b4933]':'bg-[#dfe6df]'}`}/>)}</div>}
  </section>;
}
