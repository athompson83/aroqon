"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Building2,
  ChartNoAxesCombined,
  ClipboardCheck,
  FileText,
  FolderOpen,
  Handshake,
  LayoutDashboard,
  Library,
  Link2,
  Mail,
  Menu,
  Newspaper,
  Smartphone,
  X,
  SquarePlay,
} from "lucide-react";

import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Overview", Icon: LayoutDashboard },
  { href: "/business", label: "Business", Icon: Building2 },
  { href: "/todo", label: "To-do", Icon: ClipboardCheck },
  { href: "/apps", label: "Apps", Icon: Smartphone },
  { href: "/analytics", label: "Analytics", Icon: ChartNoAxesCombined },
  { href: "/youtube", label: "YouTube", Icon: SquarePlay },
  { href: "/affiliates", label: "Affiliates", Icon: Link2 },
  { href: "/partnerships", label: "Partnerships", Icon: Handshake },
  { href: "/content", label: "Content", Icon: Library },
  { href: "/newsletters", label: "Newsletters", Icon: Newspaper },
  { href: "/reports", label: "Reports", Icon: FileText },
  { href: "/mail", label: "Mail", Icon: Mail },
  { href: "/files", label: "Files", Icon: FolderOpen },
];

export function NavLinks() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!group.current?.contains(e.target as Node)) setOpen(false);
    };
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={group} className="max-lg:order-first">
      <button
        ref={trigger}
        type="button"
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        aria-controls="hq-nav"
        className="grid size-9 place-items-center rounded-lg hover:bg-accent lg:hidden"
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
      </button>
      <nav
        id="hq-nav"
        aria-label="Main"
        className={cn(
          "gap-1 text-sm font-medium lg:flex",
          "max-lg:absolute max-lg:top-full max-lg:left-2 max-lg:max-h-[calc(100dvh-5rem)] max-lg:w-[min(24rem,calc(100%-1rem))] max-lg:grid-cols-2 max-lg:overflow-y-auto max-lg:rounded-xl max-lg:border max-lg:bg-popover max-lg:p-2 max-lg:shadow-xl",
          open ? "grid" : "hidden",
        )}
      >
        {NAV.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <div
              key={href}
              data-section={
                (
                  { "/": "Workspace", "/analytics": "Growth", "/content": "Records" } as Record<
                    string,
                    string
                  >
                )[href]
              }
            >
              {" "}
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-[10px] px-2.5 transition-colors lg:min-h-9 lg:px-2 min-[104rem]:px-3",
                  active
                    ? "bg-accent font-semibold text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {label}
              </Link>
            </div>
          );
        })}
      </nav>
    </div>
  );
}
