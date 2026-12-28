import { requireAdmin } from "@/lib/auth";
import { ExperienceRatingsPage } from "@/components/admin/experience-ratings-page";

export default async function AdminRatingsPage() {
  await requireAdmin();
  return <ExperienceRatingsPage/>;
}
