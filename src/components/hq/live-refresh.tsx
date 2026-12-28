"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";

import { cn } from "@/lib/utils";

import { refreshDue, refreshInterval } from "@/lib/refresh-policy";

// Keep refreshes scoped to the current route, including after client navigation.
export function LiveRefresh() {
  const router = useRouter();
  const pathname = usePathname();
  const interval = refreshInterval(pathname);
  const [pending, startTransition] = useTransition();
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    if (pending) return;
    let last = Date.now();
    const refresh = () => {
      const now = Date.now();
      if (!refreshDue(now, last, pending, document.visibilityState === "visible")) return;
      last = now;
      startTransition(() => router.refresh());
      setUpdatedAt(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    };
    const timer = window.setInterval(refresh, interval);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [router, pathname, interval, pending]);

  return (
    <span
      className="hidden items-center gap-2 text-xs text-muted-foreground tabular-nums sm:flex"
      title={`Checks for updates every ${interval / 1000} seconds while visible and when returning to the tab`}
    >
      <span
        className={cn(
          "h-2 w-2 rounded-full bg-good ring-4 ring-good/10",
          pending && "animate-pulse",
        )}
      />
      Live{updatedAt && <span className="xl:max-[85rem]:hidden">· {updatedAt}</span>}
    </span>
  );
}
