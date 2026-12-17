import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import { PartnerReport } from "@/components/admin/partner-report";
export default async function PartnerAdminPage(){const session=await getAdminSession("partner");if(!session)redirect("/admin/login");return <PartnerReport/>}
