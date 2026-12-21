import Link from "next/link";

import { LiveRefresh } from "@/components/hq/live-refresh";
import { NavLinks } from "@/components/hq/nav-links";
import { signOutAction } from "@/lib/actions";

export default function HqLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b bg-card">
        <div className="mx-auto flex min-h-14 max-w-[1760px] flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 sm:px-8 2xl:px-10">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold tracking-tight sm:text-lg"
          >
            <svg
              aria-hidden
              viewBox="0 0 32 32"
              className="size-7 text-teal-700 dark:text-teal-300"
              fill="none"
            >
              <path
                d="M3 28 15 4h2l12 24"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinejoin="round"
              />
              <circle cx="16" cy="22" r="3" fill="currentColor" />
            </svg>
            Aroqon HQ
          </Link>
          <NavLinks />
          <div className="ml-auto flex items-center gap-4">
            <LiveRefresh />
            <form action={signOutAction}>
              <button className="text-sm text-muted-foreground hover:text-foreground">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
