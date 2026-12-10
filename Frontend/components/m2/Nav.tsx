"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ScrollText, Store } from "lucide-react";
import { useFlipPill } from "./motion";

const LINKS = [
  { href: "/integrations", label: "Boutiques", icon: Store, match: (p: string) => p === "/integrations" || p.startsWith("/integrations/shops") },
  { href: "/integrations/logs", label: "Journal", icon: ScrollText, match: (p: string) => p.startsWith("/integrations/logs") },
];

/** Navigation segmentée : la pastille glisse (Flip) vers le lien survolé, puis revient sur la page active. */
export default function Nav() {
  const pathname = usePathname();
  const wrap = useFlipPill<HTMLElement>([pathname]);
  return (
    <nav ref={wrap} className="df-seg is--dark" aria-label="Navigation M2">
      <span data-flip-bg className="df-seg__bg" />
      {LINKS.map(({ href, label, icon: Icon, match }) => {
        const active = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            data-flip-item
            data-flip-active={active ? "" : undefined}
            aria-current={active ? "page" : undefined}
            className="df-seg__item"
          >
            <span className="df-seg__label">
              <Icon className="w-[1em] h-[1em]" strokeWidth={1.5} />
              <span className="hidden sm:inline">{label}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
