"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function MemberEventSummary({eventId}:{eventId:string}){
  const [summary,setSummary]=useState<string|null>(null);
  const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(false);
  async function load(){
    setLoading(true);setMessage("");
    try{
      const {data,error}=await createSupabaseBrowserClient().from("member_events").select("zoom_summary").eq("id",eventId).maybeSingle();
      if(error)throw error;
      if(!data?.zoom_summary){setMessage("The Zoom summary is not ready yet.");return;}
      setSummary(JSON.stringify(data.zoom_summary,null,2));
    }catch{setMessage("The meeting summary could not be loaded.");}finally{setLoading(false);}
  }
  return <div className="mt-4"><button onClick={()=>void load()} disabled={loading} className="rounded-full border border-[#dfe6df] px-4 py-2 text-xs font-bold text-[#126b4a]">{loading?"Loading summary…":"View Zoom meeting summary"}</button>{message&&<p className="mt-2 text-xs text-[#68756e]">{message}</p>}{summary&&<pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-[#f7f8f4] p-4 text-xs leading-5 text-[#334339]">{summary}</pre>}</div>;
}
