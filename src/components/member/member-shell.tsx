"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Briefcase, CalendarDays, CreditCard, GraduationCap, Home, IdCard, LifeBuoy, LogOut, Menu, Shield, Store, UserRound, Users, Building2 } from "lucide-react";
import { AcpnLogo } from "@/components/acpn-logo";

const groups = [
  ["Overview", [["/member", "Dashboard", Home], ["/member/profile", "My profile", UserRound], ["/member/id", "Digital ID", IdCard]]],
  ["Membership", [["/member/dues", "Dues and payments", CreditCard], ["/member/pharmacies", "Pharmacies", Building2], ["/member/programmes", "Programmes", GraduationCap]]],
  ["Community", [["/member/events", "Meetings", CalendarDays], ["/member/directory", "Directory", Users], ["/member/members-directory", "Find a pharmacy", Store], ["/member/marketplace", "Marketplace", Store], ["/member/jobs", "Jobs", Briefcase]]],
  ["Help", [["/member/support", "Support", LifeBuoy], ["/member/security", "Security", Shield]]],
] as const;
const bare = ["login", "register", "activate", "mfa", "reset-password", "change-password", "meetings"];

export function MemberShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  if (bare.includes(path.split("/")[2])) return <>{children}</>;
  return (
    <div className="min-h-screen bg-[#f7f8f4] lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="sticky top-0 z-30 bg-[#0b4933] text-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
        <div className="flex items-center justify-between p-4">
          <Link href="/" className="flex items-center gap-3 font-bold"><AcpnLogo />ACPN Lagos</Link>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu" className="p-2 lg:hidden"><Menu /></button>
        </div>
        <nav aria-label="Member" className={`${open ? "block" : "hidden"} absolute inset-x-0 h-[calc(100dvh-4.5rem)] overflow-y-auto bg-[#0b4933] px-3 pb-6 lg:static lg:block lg:h-auto`}>
          {groups.map(([title, links]) => (
            <div key={title} className="mt-4">
              <p className="px-3 pb-1 text-xs text-white/60">{title}</p>
              {links.map(([href, label, Icon]) => {
                const active = href === "/member" ? path === href : path.startsWith(href);
                return <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${active ? "bg-[#d8ee9a] font-bold text-[#0b4933]" : "hover:bg-white/10"}`}><Icon size={17} />{label}</Link>;
              })}
            </div>
          ))}
          <form action="/api/member/signout" method="post" className="mt-6"><button className="flex items-center gap-3 px-3 py-2 text-sm"><LogOut size={17} />Sign out</button></form>
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
