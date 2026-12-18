import { requireAdmin } from "@/lib/auth";
import { CampaignManager } from "@/components/admin/campaign-manager";

export default async function MessagesPage() {
  await requireAdmin();
  return <CampaignManager/>;
}
