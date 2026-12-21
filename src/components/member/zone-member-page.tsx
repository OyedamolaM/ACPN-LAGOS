"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Leader = { user_id: string; full_name: string };
type Member = {
  user_id: string; full_name: string; account_email: string; member_class: string;
  gender: string; date_of_birth: string | null; graduation_year: number | null;
  graduation_school: string; pcn_number: string; whatsapp_phone: string;
  premise_name: string; premise_address: string; office_phone: string;
  company_email: string; zone: string; lga: string; lcda: string;
  practice_type: string; zone_position: string; zone_position_other: string; practice_role: string;
  has_emblem: boolean | null;
};
type ZoneData = { zone: string; active_member_count: number; member_count: number; leaders: Leader[]; members: Member[]; has_more: boolean };
const pageSize = 30;
const positionLabels: Record<string, string> = {
  zonal_coordinator: "Zonal Coordinator", past_zonal_coordinator: "Past Zonal Coordinator",
  zonal_secretary: "Zonal Secretary", past_zonal_secretary: "Past Zonal Secretary",
  assistant_zonal_secretary: "Assistant Zonal Secretary", vice_zonal_secretary: "Vice Zonal Secretary",
  immediate_past_zonal_secretary: "Immediate Past Secretary", ipc_internal_auditor: "IPC Internal Auditor",
  publicity_secretary: "Publicity Secretary", financial_secretary: "Financial Secretary", treasurer: "Treasurer",
  state_chairman: "State Chairman", state_vice_chairman: "State Vice Chairman",
  immediate_past_state_chairman: "Immediate Past Chairman", other: "Other",
};

function detail(label: string, value: string | number | null | undefined, href?: string) {
  if (value === null || value === undefined || value === "") return null;
  return <div><dt className="text-[11px] font-bold uppercase tracking-wide text-[#748078]">{label}</dt><dd className="mt-0.5 break-words text-sm">{href ? <a className="text-[#126b4a] underline" href={href}>{value}</a> : value}</dd></div>;
}

export function ZoneMemberPage({ zone, isLeader = false }: { zone: string; isLeader?: boolean }) {
  const [data, setData] = useState<ZoneData | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async (nextOffset = 0) => {
    setLoading(true); setError("");
    try {
      const { data: result, error: rpcError } = await createSupabaseBrowserClient().rpc("member_zone_page", { target_zone: zone, page_size: pageSize, page_offset: nextOffset });
      if (rpcError) throw rpcError;
      setData(result as ZoneData); setOffset(nextOffset);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load this zone page."); }
    finally { setLoading(false); }
  }, [zone]);
  useEffect(() => { void load(); }, [load]);

  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href="/zone" className="text-sm font-bold text-[#126b4a]">All my zones</Link>
    <p className="mt-6 text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos · Zone</p>
    <h1 className="mt-2 text-3xl font-extrabold">{zone} Zone</h1>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68756e]">Active members and their profile details, plus the current zonal leaders.</p>
    {isLeader && <Link href="/zone/dues" className="mt-4 inline-flex rounded-full border border-[#dfe6df] bg-white px-4 py-2.5 text-sm font-semibold">Manage zonal dues and levies</Link>}
    {error && <p role="alert" className="mt-5 rounded-xl bg-[#fff5f1] p-4 text-sm text-[#9f422e]">{error}</p>}
    {data && <>
      <section className="mt-5 rounded-2xl border border-[#e4e9e1] bg-white p-5"><p className="text-xs font-bold uppercase tracking-wide text-[#748078]">Active members in this zone</p><p className="mt-1 text-2xl font-extrabold">{data.active_member_count}</p></section>
      <section className="mt-5 rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><h2 className="text-lg font-extrabold">Zone leaders</h2>{data.leaders.length ? <ul className="mt-3 divide-y divide-[#eef0ec]">{data.leaders.map(leader => <li key={leader.user_id} className="py-3 text-sm font-semibold">{leader.full_name}</li>)}</ul> : <p className="mt-3 text-sm text-[#68756e]">No active zonal leaders are listed yet.</p>}</section>
      <section className="mt-5 overflow-hidden rounded-3xl border border-[#e4e9e1] bg-white">
        <div className="flex items-center gap-3 border-b border-[#eef0ec] p-5"><Users size={19} className="text-[#126b4a]" /><div><h2 className="font-bold">Zone members</h2><p className="text-xs text-[#748078]">Showing all active members, 30 per page.</p></div></div>
        {loading ? <p className="p-5 text-sm text-[#68756e]">Loading members…</p> : data.members.length ? <div className="divide-y divide-[#eef0ec]">{data.members.map(member => <article key={member.user_id} className="p-5 sm:p-6">
          <h3 className="text-lg font-bold">{member.full_name}</h3>
          <dl className="mt-4 grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {detail("Account email", member.account_email, member.account_email ? `mailto:${member.account_email}` : undefined)}
            {detail("Member class", member.member_class)}{detail("Gender", member.gender)}{detail("Date of birth", member.date_of_birth)}
            {detail("Graduation year", member.graduation_year)}{detail("Graduation school", member.graduation_school)}
            {detail("PCN number", member.pcn_number)}{detail("WhatsApp", member.whatsapp_phone, member.whatsapp_phone ? `tel:${member.whatsapp_phone}` : undefined)}
            {detail("Premises", member.premise_name)}{detail("Premises address", member.premise_address)}
            {detail("Office telephone", member.office_phone, member.office_phone ? `tel:${member.office_phone}` : undefined)}
            {detail("Company email", member.company_email, member.company_email ? `mailto:${member.company_email}` : undefined)}
            {detail("Zone", member.zone)}{detail("LGA", member.lga)}{detail("LCDA", member.lcda)}
            {detail("Practice type", member.practice_type)}{detail("Leadership position", positionLabels[member.zone_position] ?? member.zone_position)}
            {member.zone_position === "other" && detail("Position detail", member.zone_position_other)}
            {detail("Practice role", member.practice_role)}{detail("Has emblem", member.has_emblem === null ? null : member.has_emblem ? "Yes" : "No")}
          </dl>
        </article>)}</div> : <p className="p-5 text-sm text-[#68756e]">There are no active members listed in this zone.</p>}
        {data.members.length > 0 && <div className="flex justify-between border-t border-[#eef0ec] p-4"><button disabled={loading || offset === 0} onClick={() => void load(Math.max(0, offset - pageSize))} className="rounded-full border border-[#dfe6df] px-4 py-2 text-sm disabled:opacity-40">Previous</button><button disabled={loading || !data.has_more} onClick={() => void load(offset + pageSize)} className="rounded-full border border-[#dfe6df] px-4 py-2 text-sm disabled:opacity-40">Next</button></div>}
      </section>
    </>}
  </div></main>;
}
