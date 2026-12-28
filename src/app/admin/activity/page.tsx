import {requireAdmin} from '@/lib/auth';
import {ActivityLog} from '@/components/admin/activity-log';
export const dynamic='force-dynamic';
export default async function ActivityPage(){await requireAdmin();return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8"><ActivityLog/></main>;}
