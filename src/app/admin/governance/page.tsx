import Link from "next/link";
import {requireSuperAdmin} from "@/lib/auth";
import {ExecutiveRoleManager} from "@/components/admin/executive-role-manager";
export const dynamic="force-dynamic";
export default async function GovernancePage(){await requireSuperAdmin();return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-4xl"><Link href="/admin" className="text-sm font-bold text-[#126b4a]">Administration</Link><h1 className="mt-3 text-3xl font-extrabold">Governance</h1><p className="mt-2 text-sm text-[#68756e]">Only Super Admins can assign administrator and executive access. Executives can approve zonal leader applications.</p><div className="mt-6"><ExecutiveRoleManager/></div></div></main>}
