import { requireAdmin } from "@/lib/auth";
import { AiFeedbackPage } from "@/components/admin/ai-feedback-page";

export default async function AdminAiFeedbackPage() {
  await requireAdmin();
  return <AiFeedbackPage/>;
}
