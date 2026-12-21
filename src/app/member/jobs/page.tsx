import {MemberJobs} from "@/components/member/member-jobs";
import {requireMemberSession} from "@/lib/member-auth";
export const dynamic="force-dynamic";
export default async function MemberJobsPage(){await requireMemberSession({ requireCurrentDues: true });return <MemberJobs/>;}
