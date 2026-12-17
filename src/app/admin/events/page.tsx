import {requireAdmin} from "@/lib/auth";
import {EventReports} from "@/components/admin/event-reports";
export default async function EventReportsPage(){await requireAdmin();return <EventReports/>}
