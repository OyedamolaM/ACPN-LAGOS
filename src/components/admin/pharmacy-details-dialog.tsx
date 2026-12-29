"use client";
import { useEffect, useState } from "react";
import { AutoDialog } from "@/components/ui/auto-dialog";
import { DetailFields } from "@/components/ui/directory-details";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Pharmacy = {id:string;owner_user_id:string;premise_name:string;premise_address:string;zone:string;lga:string;lcda:string;practice_type:string;office_phone:string;company_email:string;pharmacy_license_number:string;latitude:number|null;longitude:number|null;status:string};
type Person = {user_id:string;first_name:string;middle_names:string;surname:string;pcn_number:string;account_email:string;whatsapp_phone:string};
export type PharmacySelection = {pharmacyId?:string;registryKey?:string;name:string;zone?:string;memberName?:string;email?:string;phone?:string};
const name = (person: Person) => [person.first_name,person.middle_names,person.surname].filter(Boolean).join(" ") || "Name not supplied";

export function PharmacyDetailsDialog({selection,onClose}:{selection:PharmacySelection;onClose:()=>void}) {
  const [data,setData]=useState<{branch:Pharmacy|null;owner:Person|null;holders:{person:Person|null;year:number}[]}|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    let stale=false;
    async function load(){
      try{
        const client=createSupabaseBrowserClient();let ownerId:string|null=null;let branch:Pharmacy|null=null;
        if(selection.registryKey){
          const roster=await client.from("member_registry_2026").select("claimed_user_id").eq("pcn_number",selection.registryKey).maybeSingle();
          if(roster.error)throw roster.error;ownerId=roster.data?.claimed_user_id??null;
        }
        if(selection.pharmacyId||ownerId){
          let query=client.from("member_pharmacies").select("id,owner_user_id,premise_name,premise_address,zone,lga,lcda,practice_type,office_phone,company_email,pharmacy_license_number,latitude,longitude,status");
          if(selection.pharmacyId)query=query.eq("id",selection.pharmacyId);
          else query=query.eq("owner_user_id",ownerId!).eq("premise_name",selection.name);
          const found=await query.limit(2);if(found.error)throw found.error;
          // Never guess an ownership link from the pharmacy name alone.
          if(found.data?.length===1)branch=found.data[0] as Pharmacy;
        }
        let owner:Person|null=null;const holders:{person:Person|null;year:number}[]=[];
        if(branch){
          const appointments=await client.from("superintendent_appointments").select("user_id,year").eq("pharmacy_id",branch.id).eq("status","approved").order("year",{ascending:false});
          if(appointments.error)throw appointments.error;
          const ids=[...new Set([branch.owner_user_id,...(appointments.data??[]).map(row=>row.user_id)])];
          const people=await client.from("member_profiles").select("user_id,first_name,middle_names,surname,pcn_number,account_email,whatsapp_phone").in("user_id",ids);
          if(people.error)throw people.error;
          const profiles=(people.data??[]) as Person[];owner=profiles.find(p=>p.user_id===branch!.owner_user_id)??null;
          for(const appointment of appointments.data??[])holders.push({person:profiles.find(p=>p.user_id===appointment.user_id)??null,year:appointment.year});
        }
        if(!stale)setData({branch,owner,holders});
      }catch{if(!stale)setError("Additional pharmacy details could not be loaded. Close and try again.");}
    }
    void load();return()=>{stale=true;};
  },[selection]);
  const branch=data?.branch;
  return <AutoDialog label="Pharmacy details" onClose={onClose}>
    <h2 className="break-words text-2xl font-extrabold">{selection.name}</h2>
    <DetailFields fields={[["Zone",branch?.zone||selection.zone],["Address",branch?.premise_address],["LGA",branch?.lga],["LCDA",branch?.lcda],["Practice type",branch?.practice_type],["Office telephone",branch?.office_phone],["Company email",branch?.company_email],["Premises licence",branch?.pharmacy_license_number],["Premises status",branch?.status?.replaceAll("_"," ")]]}/>
    {selection.registryKey&&<section className="mt-6 border-t pt-4"><h3 className="font-bold">Superintendent listed in Excel</h3><DetailFields fields={[["Name",selection.memberName],["PCN / roster reference",selection.registryKey],["Email",selection.email],["Telephone",selection.phone]]}/></section>}
    {!data&&!error&&<p role="status" className="mt-5 text-sm">Loading linked owner and superintendent records...</p>}
    {error&&<p role="alert" className="mt-5 rounded-xl bg-[#fff1f0] p-3 text-sm text-[#ac332b]">{error}</p>}
    {data&&<><section className="mt-6 border-t pt-4"><h3 className="font-bold">Recorded owner</h3>{data.owner?<DetailFields fields={[["Name",name(data.owner)],["PCN",data.owner.pcn_number],["Email",data.owner.account_email],["Telephone",data.owner.whatsapp_phone]]}/>:<p className="mt-2 text-sm text-[#68756e]">No linked owner recorded.</p>}</section>
    <section className="mt-6 border-t pt-4"><h3 className="font-bold">Approved superintendent appointments</h3>{data.holders.length?data.holders.map((holder,index)=><DetailFields key={`${holder.year}:${index}`} fields={[["Year",holder.year],["Name",holder.person?name(holder.person):"Name not supplied"],["PCN",holder.person?.pcn_number]]}/>):<p className="mt-2 text-sm text-[#68756e]">No approved appointment recorded. The Excel superintendent is shown above when supplied.</p>}</section></>}
  </AutoDialog>;
}
