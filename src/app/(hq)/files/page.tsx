import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { senderList } from "@/lib/compose-backend";
import { FileManager } from "@/components/hq/file-manager";
export const dynamic = "force-dynamic";
export default async function FilesPage() {
  if (!(await isOwner())) redirect("/login");
  return (
    <Suspense fallback={<p className="p-6">Opening files…</p>}>
      <FileManager senders={senderList()} />
    </Suspense>
  );
}
