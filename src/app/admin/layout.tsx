import { getAdminSession } from "@/lib/auth";
import { AdminShell } from "@/components/admin/admin-shell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminSession();
  if (!session) return children;
  const [{ data: isSuperAdmin }, { data: roles }] = await Promise.all([
    session.supabase.rpc("is_super_admin"),
    session.supabase.from("member_official_roles").select("role").eq("user_id", session.user.id).eq("active", true),
  ]);
  // Partner-only and executive-only pages retain their own role-specific navigation.
  return <AdminShell email={session.user.email ?? "Administrator"} isSuperAdmin={Boolean(isSuperAdmin)} isExecutive={roles?.some(item => item.role === "executive") ?? false}>{children}</AdminShell>;
}
