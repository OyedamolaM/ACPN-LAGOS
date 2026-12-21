import {MemberSupport} from "@/components/member/member-support";
import {requireMemberSession} from "@/lib/member-auth";
export const dynamic="force-dynamic";
export default async function MemberSupportPage(){await requireMemberSession();return <MemberSupport/>;}