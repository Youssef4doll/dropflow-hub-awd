"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ScrollText, Store } from "lucide-react";

const LINKS = [
  { href: "/integrations", label: "Boutiques", icon: Store, match: (p: string) => p === "/integrations" || p.startsWith("/integrations/shops") },
  { href: "/integrations/logs", label: "Journal", icon: ScrollText, match: (p: string) => p.startsWith("/integrations/logs") },
];

/** Navigation en contrôle segmenté. */
export default function Nav() {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07]">
      {LINKS.map(({ href, label, icon: Icon, match }) => {
        const active = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium transition ${
              active ? "bg-white/[0.09] text-white shadow-[0_1px_0_0_rgba(255,255,255,0.08)_inset]" : "text-zinc-400 hover:text-white"
            }`}
          >
            <Icon className={`w-4 h-4 ${active ? "text-brand-400" : ""}`} />
            <span className="hidden sm:inline">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
