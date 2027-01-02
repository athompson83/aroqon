import Link from "next/link";
import { LogOut } from "lucide-react";

import { Brand } from "@/components/hq/brand";
import { LiveRefresh } from "@/components/hq/live-refresh";
import { NavLinks } from "@/components/hq/nav-links";
import { ThemeSwitch } from "@/components/hq/theme-switch";
import { signOutAction } from "@/lib/actions";

export default function HqLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="hq-workspace flex min-h-screen flex-col">
      <a
        href="#workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:rounded-lg focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-20 h-(--hq-header) border-b bg-card/95 backdrop-blur-xl">
        <div className="relative flex h-full w-full items-center gap-1.5 px-2 sm:gap-4 sm:px-(--hq-gutter) 2xl:gap-5">
          <Link href="/" aria-label="Aroqon HQ" className="shrink-0 rounded-lg">
            <Brand />
          </Link>
          <NavLinks />
          <span className="hidden border-l pl-4 text-xs font-medium uppercase text-muted-foreground lg:block">
            Ops center / Workspace
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
            <LiveRefresh />
            <ThemeSwitch />
            <form action={signOutAction}>
              <button
                aria-label="Sign out"
                title="Sign out"
                className="flex h-9 items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <LogOut size={17} aria-hidden />
                <span className="hidden md:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="workspace" className="min-w-0 flex-1">
        {children}
      </main>
    </div>
  );
}
