"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/analytics", label: "Analytics" },
  { href: "/apps", label: "Apps" },
  { href: "/reports", label: "Reports" },
  { href: "/youtube", label: "YouTube" },
  { href: "/affiliates", label: "Affiliates" },
  { href: "/partnerships", label: "Partnerships" },
  { href: "/todo", label: "To-do" },
  { href: "/mail", label: "Mail" },
  { href: "/files", label: "Files" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden whitespace-nowrap text-sm max-lg:order-last max-lg:w-full">
      {NAV.map((n) => {
        const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "border-b-2 px-2.5 py-2 transition-colors",
              active
                ? "border-teal-600 font-semibold text-teal-700 dark:border-teal-300 dark:text-teal-300"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
