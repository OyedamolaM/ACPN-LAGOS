"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import Link from "next/link";

type DigitalId={token:string;member_name:string;pcn_number:string;member_class:string;zone:string;practice_type:string};
export function DigitalIdCard({member}: {member:DigitalId}) {
  const [qr,setQr]=useState("");
  useEffect(()=>{void QRCode.toDataURL(`${window.location.origin}/id/${member.token}`,{width:240,margin:1,errorCorrectionLevel:"M"}).then(setQr);},[member.token]);
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-10"><div className="mx-auto max-w-xl"><Link href="/member" className="text-sm font-bold text-[#126b4a]">← Member home</Link><p className="mt-6 text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos</p><h1 className="mt-2 text-3xl font-extrabold">Digital member ID</h1><section className="mt-6 rounded-3xl border border-[#d7e3d7] bg-white p-6 shadow-sm sm:p-8"><div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start"><div className="grid min-h-56 min-w-56 place-items-center rounded-2xl bg-white p-2">{qr?<img src={qr} alt="QR code for verifying this ACPN member ID" className="h-56 w-56"/>:<span className="text-sm text-[#68756e]">Preparing QR code…</span>}</div><div><p className="text-xs font-bold uppercase tracking-wider text-[#126b4a]">Active member</p><h2 className="mt-2 text-2xl font-extrabold">{member.member_name}</h2><p className="mt-3 text-sm">PCN: <strong>{member.pcn_number}</strong></p><p className="mt-1 text-sm">Class: {member.member_class}</p><p className="mt-1 text-sm">Zone: {member.zone}</p><p className="mt-1 text-sm capitalize">Practice: {member.practice_type}</p><p className="mt-5 max-w-xs text-xs leading-5 text-[#68756e]">Scan the QR code to confirm this card against the current ACPN Lagos membership record.</p></div></div></section></div></main>;
}
