import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Bricolage_Grotesque, JetBrains_Mono } from "next/font/google";
import { FlaskConical, LogOut } from "lucide-react";
import Nav from "@/components/m2/Nav";
import LivePulse from "@/components/m2/LivePulse";
import Ticker from "@/components/m2/Ticker";
import { FlowGlyph, IntroLoader, ShellEffects } from "@/components/m2/motion";
import "./flow.css";

export const dynamic = "force-dynamic";

const AUTH_DISABLED = process.env.AUTH_DISABLED === "true";

const sans = Bricolage_Grotesque({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-df-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-df-mono", display: "swap" });

/** M2 — Intégrations boutiques : mise en page commune (thème « Flow »). */
export default async function IntegrationsLayout({ children }: { children: React.ReactNode }) {
  const session = AUTH_DISABLED ? null : await auth();
  if (!AUTH_DISABLED && !session?.user) {
    redirect("/login?callbackUrl=%2Fintegrations");
  }

  return (
    <div className={`${sans.variable} ${mono.variable} df-shell`}>
      <IntroLoader />
      <ShellEffects />
      <div aria-hidden className="df-atmos">
        <span data-aurora className="df-aurora__blob is--aqua" />
        <span data-aurora className="df-aurora__blob is--sky" />
        <span data-aurora className="df-aurora__blob is--coral" />
        <span className="df-grid" />
        <span className="df-grain" />
      </div>

      {AUTH_DISABLED && (
        <div className="relative z-[31] flex items-center justify-center gap-[0.5em] py-[0.5em] px-[1em] text-[0.75em] border-b border-[var(--df-line)] bg-[var(--df-deep)] text-[var(--df-muted)]">
          <FlaskConical className="w-[1.1em] h-[1.1em] text-[var(--df-amber)]" />
          <span className="df-mono uppercase tracking-[0.08em] text-[var(--df-amber)]">Mode démonstration</span>
          <span>· Keycloak désactivé (AUTH_DISABLED=true), poste de développement uniquement</span>
        </div>
      )}

      <header className="df-nav">
        <Link href="/dashboard" className="df-nav__brand" title="Retour au tableau de bord">
          <span className="df-nav__logo">
            <FlowGlyph />
          </span>
          <span className="hidden sm:block">
            <span className="df-nav__name">DropFlow</span>
            <span className="df-nav__sub df-mono">M2 · Intégrations</span>
          </span>
        </Link>

        <Nav />

        <div className="df-nav__right">
          <LivePulse />
          {session?.user && (
            <a href="/api/auth/logout" className="df-btn is--ghost is--small" title="Déconnexion">
              <LogOut className="df-btn__icon" />
              <span className="hidden sm:inline">Déconnexion</span>
            </a>
          )}
        </div>
      </header>
      <Ticker />

      <main className="df-container flex-1 pt-[3.5em] pb-[6em]">{children}</main>

      <footer className="relative border-t border-[var(--df-line)]">
        <div className="df-container flex flex-col sm:flex-row items-center justify-between gap-[0.75em] py-[1.75em]">
          <span className="df-eyebrow is--aqua">Shopify / WooCommerce → Gateway → M2 → M1 → RabbitMQ → M3</span>
          <span className="df-small df-mono">dropflow.events.topic</span>
        </div>
      </footer>
    </div>
  );
}
