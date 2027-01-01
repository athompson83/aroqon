import { redirect } from "next/navigation";
import { isOwner } from "@/lib/auth";
import { affiliateData, affiliateActivity } from "@/lib/hq";
import { initial } from "@/lib/affiliates";
import { AffiliateBoard } from "@/components/hq/affiliate-board";
export const dynamic = "force-dynamic";
export default async function Page() {
  if (!(await isOwner())) redirect("/login");
  const [result, activity] = await Promise.all([
    affiliateData().catch(() => null),
    affiliateActivity().catch(() => null),
  ]);
  if (!result)
    return (
      <div className="p-8">
        Affiliate data is unavailable. Reload to retry. No changes have been made.
      </div>
    );
  return (
    <>
      <div className="px-6 pt-5">
        <a className="text-sm font-semibold underline" href="/affiliates/books">
          Book performance by site and placement →
        </a>
      </div>
      <AffiliateBoard
        activity={activity}
        revision={result.revision}
        start={result.payload ?? initial}
      />
    </>
  );
}
