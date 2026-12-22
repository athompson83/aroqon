import { notFound } from "next/navigation";
import { createHmac, randomUUID } from "node:crypto";
import { sites, kit } from "@/lib/partner-sites";
import { ProposalForm } from "../form";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Partnerships | The Resuscitationist",
  description: "Explore brand partnerships in EMS education.",
};
export default async function Partner({ params }: { params: Promise<{ site: string }> }) {
  const { site: slug } = await params;
  const site = sites.find((s) => s.slug === slug);
  if (!site) notFound();
  const key = process.env.HQ_PARTNERSHIP_INGEST_TOKEN;
  const time = Date.now(),
    id = randomUUID();
  const signature =
    key &&
    createHmac("sha256", key)
      .update(JSON.stringify([site.slug, id, time]))
      .digest("hex");
  return (
    <main className="grid min-h-screen place-items-center bg-[#072431] px-4 py-8 text-white sm:px-10 [color-scheme:light]">
      <div className="grid w-full max-w-6xl items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <section>
          <a href={site.url} className="text-sm text-teal-200">
            ← {site.name}
          </a>
          <p className="mt-12 text-xs font-bold tracking-[.2em] text-teal-200">
            BRAND PARTNERSHIPS
          </p>
          <h1 className="mt-5 max-w-lg text-4xl leading-[1.06] font-semibold tracking-tight sm:text-6xl">
            Partner with {site.name}
          </h1>
          <p className="mt-6 text-lg text-slate-200">
            {site.detail}. Reach clinicians and students through an educational campaign built
            around a real learning objective.
          </p>
          <div className="mt-8 mb-4 grid grid-cols-2 gap-x-4 gap-y-5 border-y border-white/20 py-5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            {[
              ["3.6M", "Lifetime YouTube views"],
              ["56,223", "Facebook followers"],
              ["26,078", "Instagram followers"],
            ].map(([n, l]) => (
              <div key={l}>
                <strong className="text-2xl text-teal-200">{n}</strong>
                <p className="mt-1 text-xs">{l}</p>
              </div>
            ))}
            <div>
              <strong className="text-2xl text-teal-200">13,230</strong>
              <p className="mt-1 text-xs">
                LinkedIn followers
                <a
                  href="https://www.linkedin.com/in/adam-thompson-0b08a126/"
                  className="mt-1 block w-fit font-medium text-teal-200 underline underline-offset-4 hover:text-white"
                >
                  Adam Thompson
                </a>
              </p>
            </div>
          </div>
          <p className="mb-5 text-xs text-slate-300">
            The Resuscitationist network · December 2026
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <a
              href={kit}
              download
              className="inline-block rounded-full bg-teal-200 px-5 py-3 font-semibold text-slate-950 hover:bg-teal-100"
            >
              Download press kit ↓
            </a>
            <a
              href="https://www.linkedin.com/company/the-resuscitationist/"
              className="py-2 text-sm text-teal-200 underline underline-offset-4 hover:text-white"
            >
              The Resuscitationist on LinkedIn
            </a>
          </div>
        </section>
        <div className="grid min-h-72 rounded-3xl bg-white text-slate-900 shadow-xl">
          {signature ? (
            <ProposalForm source={site.slug} time={time} id={id} signature={signature} />
          ) : (
            <p className="p-8">Inquiries are temporarily unavailable.</p>
          )}
        </div>
      </div>
    </main>
  );
}
