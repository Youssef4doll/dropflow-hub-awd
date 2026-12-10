import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { DM_Mono, Inter_Tight } from "next/font/google";
import { FlaskConical, LogOut } from "lucide-react";
import Nav from "@/components/m2/Nav";
import LivePulse from "@/components/m2/LivePulse";
import { IntroLoader } from "@/components/m2/motion";
import "./osmo.css";

export const dynamic = "force-dynamic";

const AUTH_DISABLED = process.env.AUTH_DISABLED === "true";

const sans = Inter_Tight({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-df-sans", display: "swap" });
const mono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-df-mono", display: "swap" });

/** M2 — Intégrations boutiques : mise en page commune (thème inspiré d'Osmo). */
export default async function IntegrationsLayout({ children }: { children: React.ReactNode }) {
  const session = AUTH_DISABLED ? null : await auth();
  if (!AUTH_DISABLED && !session?.user) {
    redirect("/login?callbackUrl=%2Fintegrations");
  }

  return (
    <div className={`${sans.variable} ${mono.variable} df-shell`}>
      <IntroLoader />
      <div aria-hidden className="df-guides">
        <span className="df-guides__line is--center" />
      </div>

      {AUTH_DISABLED && (
        <div className="relative z-[31] flex items-center justify-center gap-[0.5em] py-[0.5em] px-[1em] text-[0.75em] bg-[#201d1d] text-[#f4f4f4]">
          <FlaskConical className="w-[1.1em] h-[1.1em] text-[#a1ff62]" />
          <span className="df-mono uppercase tracking-[0.03em]">Mode démonstration</span>
          <span className="opacity-60">· Keycloak désactivé (AUTH_DISABLED=true), poste de développement uniquement</span>
        </div>
      )}

      <header className="df-nav">
        <Link href="/dashboard" className="df-nav__brand" title="Retour au tableau de bord">
          <span className="df-nav__logo">DF</span>
          <span className="hidden sm:block">
            <span className="df-nav__name">DropFlow</span>
            <span className="df-nav__sub df-mono">M2 · Intégrations</span>
          </span>
        </Link>

        <Nav />

        <div className="df-nav__right">
          <LivePulse />
          {session?.user && (
            <a href="/api/auth/logout" className="df-btn is--ghost-dark is--small" title="Déconnexion">
              <LogOut className="df-btn__icon" />
              <span className="hidden sm:inline">Déconnexion</span>
            </a>
          )}
        </div>
      </header>

      <main className="df-container flex-1 pt-[3em] pb-[6em]">{children}</main>

      <footer className="relative z-[1] border-t border-[#e1e1e1] bg-[#f4f4f4]">
        <div className="df-container flex flex-col sm:flex-row items-center justify-between gap-[0.75em] py-[1.5em]">
          <span className="df-eyebrow">Shopify / WooCommerce → Gateway → M2 → M1 → RabbitMQ → M3</span>
          <span className="df-small df-mono">dropflow.events.topic</span>
        </div>
      </footer>
    </div>
  );
}
