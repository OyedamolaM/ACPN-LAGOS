import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { MemberDuesAdmin } from "@/components/admin/member-dues-admin";
import { LegacyDuesReconciliation } from "@/components/admin/legacy-dues-reconciliation";
import { DuesReceiptLookup } from "@/components/admin/dues-receipt-lookup";
import { ChairmanSignatureSettings } from "@/components/admin/chairman-signature-settings";
import { getChairmanSignaturePreview } from "@/lib/payments/chairman-signature";
import { MemberPaymentLedger } from "@/components/admin/member-records-and-ledger";

export const dynamic = "force-dynamic";
export default async function AdminDuesPage() {
  const {supabase,user}=await requireAdmin();
  const [{data:role}, initialPreview]=await Promise.all([
    supabase.from("admin_roles").select("role").eq("user_id",user.id).maybeSingle(),
    getChairmanSignaturePreview(),
  ]);
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl"><Link href="/admin" className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">ACPN Lagos administration</Link><h1 className="mt-2 text-3xl font-extrabold">Dues and payment administration</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#68756e]">Configure the approved dues schedule, assign zonal rate managers, and review uploaded payment proofs.</p><div className="mt-7 space-y-6"><ChairmanSignatureSettings initialPreview={initialPreview}/>{role?.role==="admin"&&<DuesReceiptLookup/>}<MemberPaymentLedger/><LegacyDuesReconciliation/><MemberDuesAdmin/></div></div></main>;
}
