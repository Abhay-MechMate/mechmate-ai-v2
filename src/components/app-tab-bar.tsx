"use client";

import { activeNav, TAB_ITEMS } from "@/components/app-nav";
import { NavIcon } from "@/components/nav-icons";
import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Phone navigation, shown below `lg`. The desktop rail stays as it is.
 * The safe-area padding keeps the bar above an iPhone home indicator.
 */
export function AppTabBar() {
  const active = activeNav(usePathname());

  return (
    <nav
      aria-label="App"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="flex items-stretch">
        {TAB_ITEMS.map((item) => {
          const selected = active === item.key;
          return (
            <li key={item.key} className="flex-1">
              <Link
                href={item.href}
                aria-current={selected ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 border-t-2 text-xs font-medium transition-colors ${
                  selected
                    ? "border-accent text-fg"
                    : "border-transparent text-fg-muted hover:text-fg"
                }`}
              >
                <NavIcon
                  name={item.icon}
                  className={`size-5 shrink-0 ${selected ? "text-accent" : "text-fg-muted"}`}
                />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}