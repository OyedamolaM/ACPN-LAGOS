import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { ChairmanSignatureSettings } from "@/components/admin/chairman-signature-settings";
import { getChairmanSignaturePreview } from "@/lib/payments/chairman-signature";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requireAdmin();
  const initialPreview = await getChairmanSignaturePreview();
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-4xl">
    <Link href="/admin" className="text-sm font-bold text-[#126b4a]">Administration</Link>
    <h1 className="mt-3 text-3xl font-extrabold">Admin settings</h1>
    <p className="mt-2 text-sm leading-6 text-[#68756e]">Manage details that appear on official member documents.</p>
    <div className="mt-6"><ChairmanSignatureSettings initialPreview={initialPreview} /></div>
  </div></main>;
}
