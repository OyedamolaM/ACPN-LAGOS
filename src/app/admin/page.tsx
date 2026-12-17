import { requireAdmin } from "@/lib/auth";
import { AdminDashboard } from "@/components/admin/dashboard";

export default async function AdminPage() {
  const { user } = await requireAdmin();
  return <AdminDashboard email={user.email ?? "Administrator"}/>;
}
