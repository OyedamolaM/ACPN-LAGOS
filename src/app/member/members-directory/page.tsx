import { MembersDirectory } from "@/components/member/members-directory";
import { requireMemberSession } from "@/lib/member-auth";

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireMemberSession();
  return <MembersDirectory />;
}
