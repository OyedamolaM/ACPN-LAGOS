import Link from "next/link";
import { SuperintendentPanel } from "@/components/member/superintendent-panel";
import { AccountApprovals, BranchLinker } from "@/components/admin/accounts-and-branches";
import { PharmacyAdmin } from "@/components/admin/pharmacy-admin";
import { ImportedPharmacies } from "@/components/admin/imported-pharmacies";
import { requireAdmin } from "@/lib/auth";

export const dynamic="force-dynamic";

export default async function AdminPharmaciesPage(){
  await requireAdmin();
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl"><Link href="/admin" className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos administration</Link><h1 className="mt-2 text-3xl font-extrabold">Pharmacy registry</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#68756e]">Review Lagos pharmacy premises and staff credentials, and export mapped pharmacy records for the selected status, zone and LGA.</p><div className="mt-7"><ImportedPharmacies/><AccountApprovals/><BranchLinker/><SuperintendentPanel admin/><PharmacyAdmin/></div></div></main>;
}
