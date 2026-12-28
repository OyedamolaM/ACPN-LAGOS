"use client";

import Link from "next/link";

type PortalView = "member" | "executive" | "admin";

export function PortalViewSwitcher({ current, isExecutive, isAdmin }: {
  current: PortalView;
  isExecutive: boolean;
  isAdmin: boolean;
}) {
  const views: { id: PortalView; label: string; href: string }[] = [
    { id: "member", label: "Member view", href: "/member" },
    ...(isExecutive ? [{ id: "executive" as const, label: "Executive view", href: "/executive" }] : []),
    ...(isAdmin ? [{ id: "admin" as const, label: "Admin view", href: "/admin" }] : []),
  ];

  if (views.length < 2) return null;

  return (
    <nav aria-label="Portal view" className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#e4e9e1] bg-white p-2">
      <span className="px-2 text-xs font-bold text-[#68756e]">Switch view</span>
      {views.map((view) => view.id === current ? (
        <span key={view.id} aria-current="page" className="rounded-full bg-[#126b4a] px-3 py-2 text-xs font-bold text-white">{view.label}</span>
      ) : (
        <Link key={view.id} href={view.href} prefetch={false} className="rounded-full border border-[#dfe6df] px-3 py-2 text-xs font-semibold text-[#234336] hover:bg-[#f7f8f4]">{view.label}</Link>
      ))}
    </nav>
  );
}
