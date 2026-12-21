import { requireAdmin } from "@/lib/auth";
import { AdminDashboard } from "@/components/admin/dashboard";

export default async function AdminPage() {
  const { supabase, user } = await requireAdmin();
  const [{ data: officialRoles }, { data: isSuperAdmin }] = await Promise.all([
    supabase.from("member_official_roles").select("role").eq("user_id", user.id).eq("active", true),
    supabase.rpc("is_super_admin"),
  ]);
  const isExecutive = officialRoles?.some((item) => item.role === "executive") ?? false;
  return <AdminDashboard email={user.email ?? "Administrator"} isExecutive={isExecutive} isSuperAdmin={Boolean(isSuperAdmin)}/>;
}
