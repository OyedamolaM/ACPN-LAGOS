import { requireAdmin } from "@/lib/auth";
import { PartnerReport } from "@/components/admin/partner-report";

export default async function PartnerAdminPage() {
  await requireAdmin("partner");
  return <PartnerReport/>;
}
