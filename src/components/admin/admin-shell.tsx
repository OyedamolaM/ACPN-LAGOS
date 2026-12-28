"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Activity, Building2, CalendarDays, ChartNoAxesCombined, ClipboardList, CreditCard, Gift, Handshake, LayoutDashboard, LifeBuoy, LogOut, Mail, Menu, Newspaper, ShieldCheck, Store, Users, BriefcaseBusiness } from "lucide-react";
import { PortalViewSwitcher } from "@/components/portal-view-switcher";

const groups = [
  { label: "Overview", items: [{ label: "Feedback overview", href: "/admin", icon: LayoutDashboard }, { label: "Experience ratings", href: "/admin/ratings", icon: ChartNoAxesCombined }, { label: "Feedback intelligence", href: "/admin/ai-feedback", icon: Activity }] },
  { label: "Membership", items: [
    { label: "Member statistics", href: "/admin/statistics", icon: ChartNoAxesCombined },
    { label: "Member applications", href: "/admin/members", icon: Users },
    { label: "Dues & payments", href: "/admin/dues", icon: CreditCard },
    { label: "Pharmacies", href: "/admin/pharmacies", icon: Store },
    { label: "Premises reports", href: "/admin/premises-reports", icon: Building2 },
  ] },
  { label: "Engagement", items: [
    { label: "News & notices", href: "/admin/announcements", icon: Newspaper },
    { label: "Member campaigns", href: "/admin/messages", icon: Mail },
    { label: "Birthdays", href: "/admin/birthdays", icon: Gift },
    { label: "Jobs", href: "/admin/jobs", icon: BriefcaseBusiness },
    { label: "Support", href: "/admin/support", icon: LifeBuoy },
  ] },
  { label: "Events & reporting", items: [
    { label: "Meetings", href: "/admin/meetings", icon: CalendarDays },
    { label: "Event surveys", href: "/admin/events", icon: ClipboardList },
    { label: "Schemes & programmes", href: "/admin/programmes", icon: Activity },
    { label: "Improvement tracker", href: "/admin/tasks", icon: ClipboardList },
    { label: "Partner report", href: "/admin/partners", icon: Handshake },
  ] },
];

export function AdminShell({ children, email, isExecutive, isSuperAdmin }: {
  children: React.ReactNode; email: string; isExecutive: boolean; isSuperAdmin: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  if (["/admin/login", "/admin/reset-password"].includes(pathname)) return children;

  async function signOut() {
    setSigningOut(true); setError("");
    try {
      const response = await fetch("/api/admin/auth/signout", { method: "POST" });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
      router.replace("/admin/login"); router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
      setSigningOut(false);
    }
  }

  const navigation = <nav aria-label="Administration" className="space-y-5 p-4">
    {groups.map(group => <div key={group.label}>
      <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-white/50">{group.label}</p>
      <div className="space-y-1">{group.items.map(item => {
        const active = pathname === item.href || (item.href !== "/admin" && pathname.startsWith(`${item.href}/`));
        return <Link key={item.href} href={item.href} prefetch={false} aria-current={active ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${active ? "bg-white text-[#126b4a] shadow-sm" : "text-white/80 hover:bg-white/10 hover:text-white"}`}><item.icon size={17} aria-hidden="true" className="shrink-0"/>{item.label}</Link>;
      })}</div>
    </div>)}
    {isSuperAdmin && <Link href="/admin/governance" prefetch={false} aria-current={pathname.startsWith("/admin/governance") ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${pathname.startsWith("/admin/governance") ? "bg-white text-[#126b4a]" : "text-white/80 hover:bg-white/10"}`}><ShieldCheck size={17} aria-hidden="true"/>Governance</Link>}
  </nav>;

  return <div className="min-h-screen bg-[#f7f8f4] lg:pl-64">
    <a href="#admin-content" className="sr-only z-50 rounded-lg bg-white p-3 text-[#126b4a] focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
    <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-[#0c4636] lg:flex">
      <Link href="/admin" prefetch={false} className="border-b border-white/10 px-7 py-6 text-white"><span className="block text-lg font-extrabold tracking-wide">ACPN LAGOS</span><span className="mt-1 block text-xs text-white/60">Administration · CEC 2027</span></Link>
      <div className="min-h-0 flex-1 overflow-y-auto">{navigation}</div>
      <div className="border-t border-white/10 p-5"><p className="text-xs font-semibold text-white">Administrator</p><p className="mt-1 truncate text-xs text-white/60" title={email}>{email}</p></div>
    </aside>
    <header className="border-b border-[#e4e9e1] bg-white px-4 py-4 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-bold text-[#126b4a]">Administration</p><p className="mt-0.5 text-xs text-[#68756e]">ACPN Lagos member & conference portal</p></div><div className="flex flex-wrap items-center gap-3"><PortalViewSwitcher current="admin" isExecutive={isExecutive} isAdmin/><button type="button" disabled={signingOut} onClick={signOut} className="flex items-center gap-2 rounded-xl border border-[#dfe6df] px-3 py-2 text-xs font-semibold disabled:opacity-50"><LogOut size={15} aria-hidden="true"/>{signingOut ? "Signing out…" : "Sign out"}</button></div></div>
      {error && <p role="alert" className="mt-3 text-sm text-[#9f422e]">{error}</p>}
      <details key={pathname} className="mt-4 overflow-hidden rounded-xl bg-[#0c4636] text-white lg:hidden"><summary className="cursor-pointer px-4 py-3 text-sm font-semibold"><Menu size={17} aria-hidden="true" className="mr-2 inline"/>Admin menu</summary><div className="max-h-[65vh] overflow-y-auto border-t border-white/10">{navigation}</div></details>
    </header>
    <div id="admin-content" tabIndex={-1} className="min-w-0 outline-none">{children}</div>
  </div>;
}
