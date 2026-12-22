import { Suspense } from "react";
import { redirect } from "next/navigation";
import Compose from "@/components/mail/compose";
import { isOwner } from "@/lib/auth";
import { readOutreach, readPartnerships } from "@/lib/hq";

export const dynamic = "force-dynamic";

export default async function ComposePage() {
  if (!(await isOwner())) redirect("/login");
  const [outreach, inquiries] = await Promise.all([
    readOutreach().catch(() => []),
    readPartnerships(0).catch(() => []),
  ]);
  const leads = [
    ...outreach
      .filter((p) => p.stage !== "opted_out")
      .map(({ id, company, name, email }) => ({
        id,
        name: [company, name].filter(Boolean).join(" · "),
        email,
      })),
    ...inquiries.map(({ id, company, name, email }) => ({
      id: "inquiry:" + id,
      name: [company, name].filter(Boolean).join(" · "),
      email,
    })),
  ].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Suspense fallback={<p className="p-6">Opening mail…</p>}>
      <Compose leads={leads} />
    </Suspense>
  );
}
