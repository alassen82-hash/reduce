"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarDays, ListChecks, Settings } from "lucide-react";
import { t } from "@/i18n/da";

const TABS = [
  { href: "/plan", label: t("nav.plan"), Icon: CalendarDays },
  { href: "/list", label: t("nav.list"), Icon: ListChecks },
  { href: "/recipes", label: t("nav.recipes"), Icon: BookOpen },
  { href: "/settings", label: t("nav.settings"), Icon: Settings },
];

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Hovedmenu"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-xl justify-between px-3 pt-2.5 pb-3">
        {TABS.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/") || (href === "/list" && pathname.startsWith("/lists"));
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className="flex flex-col items-center gap-1"
              >
                <span
                  className={`flex h-[30px] w-14 items-center justify-center rounded-full ${active ? "bg-primary-soft" : ""}`}
                >
                  <Icon size={20} className={active ? "text-primary" : "text-muted"} aria-hidden />
                </span>
                <span className={`text-[11px] ${active ? "font-semibold text-primary" : "text-muted"}`}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
