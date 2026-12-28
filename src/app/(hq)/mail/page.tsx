import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { senderList } from "@/lib/compose-backend";
import { buildBrandSummaries } from "@/lib/brand-summary";
import { Mail } from "@/components/mail/mail";
import { loadDashboard } from "@/lib/hq";
import { organize } from "@/lib/mail-organize";
import { fetchMail } from "@/lib/resend";

export const dynamic = "force-dynamic";

export default async function MailPage() {
  if (!(await isOwner())) redirect("/login");
  const [data, mail] = await Promise.all([loadDashboard(), fetchMail()]);
  return (
    <div className="flex h-[calc(100dvh-var(--hq-header))] flex-col">
      {mail.error && (
        <p className="border-b bg-card px-4 py-2 text-sm text-bad">Resend: {mail.error}</p>
      )}
      <div className="min-h-0 flex-1">
        <Suspense fallback={<p className="p-4">Opening mail…</p>}>
          <Mail
            mails={organize(mail.mails, data.triage)}
            senders={senderList()}
            summaries={buildBrandSummaries(data)}
            cursors={mail.cursors}
          />
        </Suspense>
      </div>
    </div>
  );
}
