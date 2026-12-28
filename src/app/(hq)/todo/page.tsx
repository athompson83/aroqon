import { TodoBoard } from "@/components/hq/todo-board";
import { loadDashboard } from "@/lib/hq";
import { isStaleTask } from "@/lib/status";

export const dynamic = "force-dynamic";

export default async function TodoPage() {
  const data = await loadDashboard();
  const now = Date.now();
  return (
    <div className="hq-page py-4 sm:py-6">
      <TodoBoard
        tasks={data.tasks}
        projects={data.projects.map((p) => ({ slug: p.slug, name: p.name }))}
        staleIds={data.tasks
          .filter((t) => t.owner === "owner" && isStaleTask(t, now))
          .map((t) => t.id)}
      />
    </div>
  );
}
