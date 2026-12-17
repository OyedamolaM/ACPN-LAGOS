import { requireAdmin } from "@/lib/auth";
import { TasksPanel } from "@/components/admin/tasks-panel";

export default async function TasksPage(){await requireAdmin();return <TasksPanel/>;}
