import { MembersDirectory } from "@/components/member/members-directory";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireAdmin();
  return <MembersDirectory />;
}
