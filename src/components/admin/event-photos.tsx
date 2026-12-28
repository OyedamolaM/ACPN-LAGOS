"use client";
import {useCallback,useEffect,useState} from 'react';
import {createSupabaseBrowserClient} from '@/lib/supabase/browser';
import {compressUploadImage} from '@/lib/media/compress-image';
type Picture={id:string;url:string};
export function EventPhotos({eventId}:{eventId:string}){
  const [photos,setPhotos]=useState<Picture[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
  const load=useCallback(async()=>{const {data,error}=await createSupabaseBrowserClient().from('member_event_images').select('id,url').eq('event_id',eventId).order('created_at');if(error)setStatus('Could not load event pictures.');else setPhotos(data??[]);},[eventId]);
  useEffect(()=>{void load();},[load]);
  async function add(files:File[]){if(files.length+photos.length>20){setStatus('Choose up to 20 event photos.');return;}setBusy(true);let saved=0;
    for(const file of files){try{setStatus(`Compressing and uploading ${saved+1} of ${files.length}...`);const client=createSupabaseBrowserClient(),bucket=client.storage.from('event-images'),path=`${eventId}/${crypto.randomUUID()}.jpg`;const upload=await bucket.upload(path,await compressUploadImage(file),{contentType:'image/jpeg'});if(upload.error)throw upload.error;const row=await client.from('member_event_images').insert({event_id:eventId,url:bucket.getPublicUrl(path).data.publicUrl});if(row.error)throw row.error;saved++;}catch{setStatus('Some images could not be uploaded.');}}
    await load();setStatus(`${saved} of ${files.length} photos added. Images are compressed automatically.`);setBusy(false);
  }
  async function remove(photo:Picture){if(!confirm('Remove this photo from the event?'))return;const {error}=await createSupabaseBrowserClient().from('member_event_images').delete().eq('id',photo.id);if(error)setStatus('Could not remove the photo.');else await load();}
  return <div className="mt-4"><label className="block text-sm font-bold">Event pictures<input disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" multiple className="mt-2 block text-xs font-normal" onChange={e=>void add([...(e.target.files??[])])}/></label><p className="mt-1 text-xs text-[#68756e]">Up to 20 pictures, resized and compressed automatically.</p><div className="mt-3 flex flex-wrap gap-3">{photos.map(photo=><div key={photo.id}><img src={photo.url} alt="Event photo" className="h-20 w-24 rounded-lg object-cover"/><button type="button" disabled={busy} onClick={()=>void remove(photo)} className="text-xs font-semibold text-[#9f422e]">Remove</button></div>)}</div>{status&&<p role="status" className="mt-2 text-xs">{status}</p>}</div>;
}
