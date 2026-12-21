"use client";

import { FormEvent, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Receipt={id:string;user_id:string;receipt_number:string;payer_email:string;pharmacy_name:string|null;membership_year:number;zone:string;total_amount_kobo:number;paid_at:string;payment_method:string;provider_reference:string};

export function DuesReceiptLookup(){
  const [number,setNumber]=useState("");const [receipt,setReceipt]=useState<Receipt|null>(null);const [memberActive,setMemberActive]=useState(false);const [searched,setSearched]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  async function find(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError("");setReceipt(null);setMemberActive(false);setSearched(false);
    try{
      const sb=createSupabaseBrowserClient();
      const {data,error:queryError}=await sb.from("member_dues_payments").select("id,user_id,receipt_number,payer_email,pharmacy_name,membership_year,zone,total_amount_kobo,paid_at,payment_method,provider_reference").eq("receipt_number",number.trim().toUpperCase()).eq("status","paid").maybeSingle();
      if(queryError)throw queryError;
      if(data){const {data:profile,error:profileError}=await sb.from("member_profiles").select("profile_status").eq("user_id",data.user_id).maybeSingle();if(profileError)throw profileError;setMemberActive(profile?.profile_status==="active");}
      setReceipt(data as Receipt|null);setSearched(true);
    }catch{setError("Could not look up this receipt. Please try again.");}finally{setBusy(false);}
  }
  return <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><h2 className="text-lg font-extrabold">Find or reissue a dues receipt</h2><p className="mt-1 text-sm leading-6 text-[#68756e]">Enter the full receipt number to check its payment record. Reissuing keeps the same number and is recorded in the payment audit.</p><form onSubmit={find} className="mt-4 flex flex-wrap gap-2"><input aria-label="Receipt number" value={number} onChange={e=>setNumber(e.target.value)} required maxLength={80} placeholder="ACPN-2027-00000001" className="min-w-0 flex-1 rounded-xl border border-[#dfe6df] px-4 py-3 text-sm"/><button disabled={busy} className="rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy?"Searching…":"Find receipt"}</button></form>{error&&<p role="alert" className="mt-4 text-sm text-[#9f422e]">{error}</p>}{searched&&!receipt&&<p className="mt-4 text-sm text-[#68756e]">No confirmed dues receipt was found with that number.</p>}{receipt&&<div className="mt-4 rounded-2xl bg-[#f7f8f4] p-4 text-sm"><p className="font-bold text-[#126b4a]">Confirmed payment · {receipt.receipt_number}</p><p className="mt-2">{receipt.payer_email} · {receipt.pharmacy_name||"Earlier payment, branch not assigned"}</p><p className="mt-1">{receipt.membership_year} · {receipt.zone} · {new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(receipt.total_amount_kobo/100)}</p><p className="mt-1 text-xs text-[#68756e]">{receipt.payment_method.replaceAll("_"," ")} · {receipt.provider_reference} · {new Date(receipt.paid_at).toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"})}</p><a href={`/api/member/dues/receipts/${receipt.id}`} className="mt-4 inline-flex rounded-full border border-[#dfe6df] bg-white px-4 py-2 font-bold text-[#126b4a]">Download receipt again</a>{memberActive&&<a href={`/api/member/dues/receipts/${receipt.id}/clearance`} className="ml-2 mt-4 inline-flex rounded-full border border-[#dfe6df] bg-white px-4 py-2 font-bold text-[#126b4a]">Download clearance</a>}</div>}</section>;
}
