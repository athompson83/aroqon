import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { readApps } from "@/lib/app-storage";
import { loadDashboard } from "@/lib/hq";
import { Portfolio } from "./portfolio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Apps · Aroqon HQ" };

export default async function AppsPage() {
  if (!(await isOwner())) redirect("/login");
  const [apps, dashboard] = await Promise.all([
    readApps().catch(() => null),
    loadDashboard().catch(() => null),
  ]);
  if (!apps)
    return (
      <section className="mx-auto max-w-3xl p-8">
        <h1 className="text-2xl font-semibold">Apps</h1>
        <p role="alert" className="my-4">
          Could not read private app data. Refresh to retry.
        </p>
        <a className="underline" href="https://appstoreconnect.apple.com/apps">
          Open App Store Connect
        </a>
      </section>
    );
  const tasks = dashboard?.tasks
    .filter((t) => /^\[App \d+\] /.test(t.title) && !["done", "dropped"].includes(t.status))
    .map(({ id, title, priority, status, due_on }) => ({ id, title, priority, status, due_on }));
  return <Portfolio apps={apps.rows} tasks={tasks ?? null} now={Date.now()} />;
}
