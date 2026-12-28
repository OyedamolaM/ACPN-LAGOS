"use client";

import { compressUploadImage } from "@/lib/media/compress-image";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Notice = { id:string; created_by:string; title:string; summary:string; body:string; category:string; status:string; published_at:string|null; updated_at:string; image_url:string; author_name:string; images:string[] };
type Draft = { id:string|null; title:string; summary:string; body:string; category:string; status:string; image_url:string; author_name:string; images:string[] };
const blank:Draft = { id:null, title:"", summary:"", body:"", category:"Announcement", status:"draft", image_url:"", author_name:"", images:[] };

export function AnnouncementsManager({isAdmin,userId}:{isAdmin:boolean;userId:string}) {
  const [notices,setNotices]=useState<Notice[]>([]);
  const [draft,setDraft]=useState<Draft>(blank);
  const [page,setPage]=useState(0);
  const [hasNext,setHasNext]=useState(false);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");

  const dialog=useRef<HTMLDialogElement>(null);
  async function upload(files:FileList|null){
    if(!files?.length)return;
    if(files.length+draft.images.length>20){setError("Choose up to 20 pictures.");return;}
    setBusy(true);setError("");
    try{const bucket=createSupabaseBrowserClient().storage.from("news-images");
      for(const file of [...files]){const path=`${crypto.randomUUID()}.jpg`;const {error}=await bucket.upload(path,await compressUploadImage(file),{contentType:"image/jpeg"});if(error)throw error;
        const url=bucket.getPublicUrl(path).data.publicUrl;setDraft(v=>({...v,image_url:v.image_url||url,images:[...v.images,url]}));}
    }catch(cause){setError(cause instanceof Error?cause.message:"Could not upload the picture. Try again.");}finally{setBusy(false);}
  }
  const load=useCallback(async()=>{
    setLoading(true);
    try {
      const {data,error:e}=await createSupabaseBrowserClient().from("chapter_announcements").select("id,created_by,title,summary,body,category,status,published_at,updated_at,image_url,author_name,images").order("updated_at",{ascending:false}).order("id",{ascending:false}).range(page*25,page*25+25);
      if(e) throw e;
      const rows=(data??[]) as Notice[];setHasNext(rows.length>25);setNotices(rows.slice(0,25));setError("");
    } catch {setError("Could not load notices. Check executive publishing access and the announcements migration.");}
    finally {setLoading(false);}
  },[page]);
  useEffect(()=>{void load();},[load]);

  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError("");setMessage("");
    try {
      const {data:savedId,error:requestError}=await createSupabaseBrowserClient().rpc("save_chapter_announcement",{notice_id:draft.id,notice_title:draft.title.trim(),notice_summary:draft.summary.trim(),notice_body:draft.body.trim(),notice_category:draft.category,notice_status:draft.status});
      if(requestError)throw requestError;
      const {error:mediaError}=await createSupabaseBrowserClient().rpc("set_announcement_gallery",{target_notice:savedId,pictures:draft.images,gallery_author:draft.author_name});
      if(mediaError){setDraft(v=>({...v,id:savedId as string}));throw mediaError;}
      setMessage(draft.status==="published"?"Notice published on the website.":draft.status==="archived"?"Notice archived and removed from the public website.":"Draft saved.");
      setDraft(blank);if(page!==0)setPage(0);else await load();
    } catch {setError("Could not save this notice. Check the fields and confirm that your account has publishing access.");}
    finally {setBusy(false);}
  }

  return <div className="grid gap-6">
    <button type="button" onClick={()=>{setDraft(blank);setError("");setMessage("");dialog.current?.showModal();}} className="justify-self-start rounded-full bg-[#126b4a] px-6 py-3 text-sm font-bold text-white">Post news</button>
    <dialog ref={dialog} aria-label="News article" className="m-auto max-h-[90vh] w-[min(48rem,95vw)] overflow-y-auto rounded-3xl p-0 backdrop:bg-black/50"><button type="button" onClick={()=>dialog.current?.close()} className="float-right m-4 text-sm font-bold underline">Close</button><section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-extrabold">{draft.id?"Edit notice":"Create a notice"}</h2>{draft.id&&<button type="button" onClick={()=>{setDraft(blank);setError("");setMessage("");}} className="text-sm font-bold text-[#126b4a]">New notice</button>}</div><p className="mt-2 text-sm leading-6 text-[#68756e]">Drafts are private. Publishing makes the notice visible to everyone on the website.</p>
      {error&&<p role="alert" className="mt-4 rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}{message&&<p role="status" className="mt-4 rounded-xl bg-[#f0f6ee] p-3 text-sm text-[#315942]">{message}</p>}
      <form onSubmit={save} className="mt-5 space-y-4"><label className="block text-sm font-bold">Title<input required maxLength={180} value={draft.title} onChange={e=>setDraft(v=>({...v,title:e.target.value}))} className="mt-2 block w-full rounded-xl border border-[#dfe6df] p-3 font-normal"/></label><label className="block text-sm font-bold">Short summary<textarea required maxLength={350} rows={2} value={draft.summary} onChange={e=>setDraft(v=>({...v,summary:e.target.value}))} className="mt-2 block w-full rounded-xl border border-[#dfe6df] p-3 font-normal"/></label><label className="block text-sm font-bold">Notice<textarea required maxLength={20000} rows={10} value={draft.body} onChange={e=>setDraft(v=>({...v,body:e.target.value}))} className="mt-2 block w-full rounded-xl border border-[#dfe6df] p-3 font-normal"/></label><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">Category<select value={draft.category} onChange={e=>setDraft(v=>({...v,category:e.target.value}))} className="mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white p-3 font-normal"><option>Announcement</option><option>Public notice</option><option>News</option></select></label><label className="text-sm font-bold">Visibility<select value={draft.status} onChange={e=>setDraft(v=>({...v,status:e.target.value}))} className="mt-2 block w-full rounded-xl border border-[#dfe6df] bg-white p-3 font-normal"><option value="draft">Draft</option><option value="published">Published</option>{isAdmin&&<option value="archived">Archived</option>}</select></label></div><label className="block text-sm font-bold">Author<input maxLength={120} value={draft.author_name} onChange={e=>setDraft(v=>({...v,author_name:e.target.value}))} className="mt-2 block w-full rounded-xl border border-[#dfe6df] p-3 font-normal"/></label><label className="block text-sm font-bold">Pictures<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e=>void upload(e.target.files)} className="mt-2 block w-full font-normal"/><span className="mt-1 block text-xs font-normal text-[#68756e]">Up to 20 pictures. Automatically resized and compressed; the first picture is the cover.</span></label><div className="flex flex-wrap gap-3">{draft.images.map((url,i)=><div key={url}><img src={url} alt={`Photo ${i+1}`} className="h-24 w-28 rounded-xl object-contain"/><button type="button" disabled={busy} onClick={()=>setDraft(v=>{const images=v.images.filter(item=>item!==url);return {...v,images,image_url:images[0]||""};})} className="text-xs text-[#9f422e] underline">Remove</button></div>)}</div>{error&&<p role="alert" className="text-sm text-[#9f422e]">{error}</p>}<button disabled={busy} className="rounded-full bg-[#126b4a] px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{busy?"Saving…":draft.status==="published"?"Save and publish":draft.status==="archived"?"Save and archive":"Save draft"}</button></form>
    </section></dialog>
    <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><h2 className="text-lg font-extrabold">All notices</h2>{loading?<p className="mt-4 text-sm text-[#68756e]">Loading notices…</p>:notices.length?<div className="mt-4 divide-y divide-[#eef0ec]">{notices.map(notice=><article key={notice.id} className="py-4"><div className="flex items-start justify-between gap-3"><div><p className="font-bold">{notice.title}</p><p className="mt-1 text-xs capitalize text-[#68756e]">{notice.category} · {notice.status} · Updated {new Date(notice.updated_at).toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"})}</p><p className="mt-2 text-sm text-[#68756e]">{notice.summary}</p></div>{(isAdmin||notice.created_by===userId)&&<button type="button" onClick={()=>{setDraft({id:notice.id,title:notice.title,summary:notice.summary,body:notice.body,category:notice.category,status:notice.status,image_url:notice.image_url,author_name:notice.author_name,images:notice.images?.length?notice.images:notice.image_url?[notice.image_url]:[]});setMessage("");setError("");dialog.current?.showModal();}} className="shrink-0 rounded-full border border-[#dfe6df] px-4 py-2 text-xs font-bold">Edit</button>}</div></article>)}</div>:<p className="mt-4 text-sm text-[#68756e]">No notices on this page.</p>}<div className="mt-4 flex gap-3 text-sm font-semibold text-[#126b4a]"><button disabled={page===0||loading} onClick={()=>setPage(v=>v-1)} className="disabled:opacity-40">Previous</button><span className="text-[#68756e]">Page {page+1}</span><button disabled={!hasNext||loading} onClick={()=>setPage(v=>v+1)} className="disabled:opacity-40">Next</button></div></section>
  </div>;
}
