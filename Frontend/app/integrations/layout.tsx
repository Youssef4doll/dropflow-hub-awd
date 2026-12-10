import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ArrowLeft, FlaskConical, LogOut } from "lucide-react";
import Nav from "@/components/m2/Nav";
import LivePulse from "@/components/m2/LivePulse";

export const dynamic = "force-dynamic";

const AUTH_DISABLED = process.env.AUTH_DISABLED === "true";

const sans = Inter({ subsets: ["latin"], variable: "--font-m2-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-m2-mono", display: "swap" });

/** M2 — Intégrations boutiques : mise en page commune (thème « Midnight Ember »). */
export default async function IntegrationsLayout({ children }: { children: React.ReactNode }) {
  const session = AUTH_DISABLED ? null : await auth();
  if (!AUTH_DISABLED && !session?.user) {
    redirect("/login?callbackUrl=%2Fintegrations");
  }

  return (
    // shrink-0 : le <body> est une colonne de hauteur fixe ; sans cela le fond s'arrête à la première hauteur d'écran
    <div
      className={`${sans.variable} ${mono.variable} m2-shell relative min-h-screen shrink-0 text-zinc-100 flex flex-col [font-family:var(--font-m2-sans)] [&_.font-mono]:[font-family:var(--font-m2-mono)] selection:bg-brand-500/30`}
    >
      <div aria-hidden className="m2-grid-bg pointer-events-none absolute inset-x-0 top-0 h-[32rem]" />

      {AUTH_DISABLED && (
        <div className="relative z-30 bg-amber-400/10 border-b border-amber-400/20 text-amber-200/90 text-[11px] px-4 py-1.5 flex items-center justify-center gap-2">
          <FlaskConical className="w-3.5 h-3.5" />
          Mode démonstration : authentification Keycloak désactivée (AUTH_DISABLED=true). Ne jamais l&apos;utiliser hors poste de développement.
        </div>
      )}

      <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#07080c]/70 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/dashboard" className="flex items-center gap-3 shrink-0" title="Retour au tableau de bord">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-400 via-brand-500 to-rose-500 flex items-center justify-center font-black text-white text-sm shadow-lg shadow-brand-500/30 ring-1 ring-white/20">
              DF
            </div>
            <div className="hidden sm:flex flex-col leading-tight">
              <span className="font-semibold text-[15px] text-white tracking-tight">DropFlow Hub</span>
              <span className="text-[11px] text-zinc-500">M2 · Intégrations boutiques</span>
            </div>
          </Link>

          <Nav />

          <div className="flex items-center gap-3">
            <LivePulse />
            <Link href="/dashboard" className="hidden lg:inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition">
              <ArrowLeft className="w-3.5 h-3.5" />
              Tableau de bord
            </Link>
            {session?.user && (
              <a href="/api/auth/logout" className="m2-btn-ghost !px-3 !py-2 text-xs hover:!text-rose-200 hover:!border-rose-500/40">
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Déconnexion</span>
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="relative flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">{children}</main>

      <footer className="relative border-t border-white/[0.05] py-5 text-center text-[11px] text-zinc-600 px-4">
        Shopify / WooCommerce → Gateway → M2 → M1 (stock) → RabbitMQ <span className="font-mono">dropflow.events.topic</span> → M3
      </footer>
    </div>
  );
}
