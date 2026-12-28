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
  Link2,
  Mail,
  Menu,
  Smartphone,
  X,
  SquarePlay,
} from "lucide-react";

import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Overview", Icon: LayoutDashboard },
  { href: "/business", label: "Business", Icon: Building2 },
  { href: "/analytics", label: "Analytics", Icon: ChartNoAxesCombined },
  { href: "/apps", label: "Apps", Icon: Smartphone },
  { href: "/reports", label: "Reports", Icon: FileText },
  { href: "/youtube", label: "YouTube", Icon: SquarePlay },
  { href: "/affiliates", label: "Affiliates", Icon: Link2 },
  { href: "/partnerships", label: "Partnerships", Icon: Handshake },
  { href: "/todo", label: "To-do", Icon: ClipboardCheck },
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
    <div ref={group} className="max-2xl:order-first">
      <button
        ref={trigger}
        type="button"
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        aria-controls="hq-nav"
        className="grid size-9 place-items-center rounded-lg hover:bg-accent 2xl:hidden"
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
      </button>
      <nav
        id="hq-nav"
        aria-label="Main"
        className={cn(
          "gap-1 text-sm font-medium 2xl:flex",
          "max-2xl:absolute max-2xl:top-full max-2xl:left-2 max-2xl:max-h-[calc(100dvh-5rem)] max-2xl:w-[min(24rem,calc(100%-1rem))] max-2xl:grid-cols-2 max-2xl:overflow-y-auto max-2xl:rounded-xl max-2xl:border max-2xl:bg-popover max-2xl:p-2 max-2xl:shadow-xl",
          open ? "grid" : "hidden",
        )}
      >
        {NAV.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              onClick={() => setOpen(false)}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-[10px] px-2.5 transition-colors 2xl:min-h-9 2xl:px-2 min-[104rem]:px-3",
                active
                  ? "bg-accent font-semibold text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0 2xl:hidden min-[104rem]:block" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
