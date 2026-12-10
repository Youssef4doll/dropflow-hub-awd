"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, Info, Search, X, type LucideIcon } from "lucide-react";
import type { LogType, OrderStatus, Platform } from "@/lib/m2";

export const STATUS_META: Record<OrderStatus, { label: string; cls: string; dot: string; bar: string; glow: string }> = {
  RECEIVED: { label: "Reçue", cls: "bg-sky-400/10 text-sky-300 ring-sky-400/25", dot: "bg-sky-400", bar: "bg-sky-400", glow: "from-sky-500/20" },
  IMPORTED: {
    label: "Importée",
    cls: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25",
    dot: "bg-emerald-400",
    bar: "bg-emerald-400",
    glow: "from-emerald-500/20",
  },
  REJECTED: { label: "Refusée", cls: "bg-rose-400/10 text-rose-300 ring-rose-400/25", dot: "bg-rose-400", bar: "bg-rose-400", glow: "from-rose-500/20" },
  QUARANTINED: {
    label: "En quarantaine",
    cls: "bg-amber-400/10 text-amber-300 ring-amber-400/25",
    dot: "bg-amber-400",
    bar: "bg-amber-400",
    glow: "from-amber-500/20",
  },
};

export const STATUSES: OrderStatus[] = ["RECEIVED", "IMPORTED", "REJECTED", "QUARANTINED"];

export function StatusBadge({ status }: { status: OrderStatus }) {
  const meta = STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ring-1 ring-inset ${meta.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dot} ${status === "RECEIVED" ? "animate-pulse" : ""}`} />
      {meta.label}
    </span>
  );
}

/** Barre empilée : répartition des commandes par statut. */
export function StatusBar({ counts, className = "" }: { counts: Record<OrderStatus, number>; className?: string }) {
  const total = STATUSES.reduce((sum, s) => sum + counts[s], 0);
  return (
    <div className={`flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] ${className}`}>
      {total > 0 &&
        STATUSES.map((s) =>
          counts[s] > 0 ? (
            <div
              key={s}
              className={`${STATUS_META[s].bar} transition-all duration-700`}
              style={{ width: `${(counts[s] / total) * 100}%` }}
              title={`${STATUS_META[s].label} : ${counts[s]}`}
            />
          ) : null
        )}
    </div>
  );
}

export function PlatformBadge({ platform }: { platform: Platform }) {
  const shopify = platform === "SHOPIFY";
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ring-1 ring-inset ${
        shopify ? "bg-lime-400/10 text-lime-300 ring-lime-400/25" : "bg-violet-400/10 text-violet-300 ring-violet-400/25"
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-sm ${shopify ? "bg-lime-400" : "bg-violet-400"}`} />
      {shopify ? "Shopify" : "WooCommerce"}
    </span>
  );
}

/** Avatar de boutique : initiales sur dégradé dérivé du nom. */
export function ShopAvatar({ name, platform, size = "md" }: { name: string; platform: Platform; size?: "md" | "lg" }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  const grad = platform === "SHOPIFY" ? "from-lime-400/80 to-emerald-600/80" : "from-violet-400/80 to-indigo-600/80";
  const dims = size === "lg" ? "w-14 h-14 text-lg rounded-2xl" : "w-11 h-11 text-sm rounded-xl";
  return (
    <div className={`${dims} shrink-0 bg-gradient-to-br ${grad} flex items-center justify-center font-bold text-white ring-1 ring-white/20 shadow-lg shadow-black/40`}>
      {initials}
    </div>
  );
}

export const LOG_META: Record<LogType, { label: string; cls: string; dot: string }> = {
  SHOP_CONNECTED: { label: "Boutique connectée", cls: "text-sky-300 bg-sky-400/10 ring-sky-400/25", dot: "bg-sky-400" },
  WEBHOOK_RECEIVED: { label: "Webhook reçu", cls: "text-zinc-300 bg-white/[0.05] ring-white/10", dot: "bg-zinc-400" },
  WEBHOOK_DUPLICATE: { label: "Doublon ignoré", cls: "text-violet-300 bg-violet-400/10 ring-violet-400/25", dot: "bg-violet-400" },
  SIGNATURE_REJECTED: { label: "Signature refusée", cls: "text-rose-300 bg-rose-400/10 ring-rose-400/25", dot: "bg-rose-400" },
  ORDER_IMPORTED: { label: "Commande importée", cls: "text-emerald-300 bg-emerald-400/10 ring-emerald-400/25", dot: "bg-emerald-400" },
  ORDER_REJECTED: { label: "Commande refusée", cls: "text-rose-300 bg-rose-400/10 ring-rose-400/25", dot: "bg-rose-400" },
  ORDER_QUARANTINED: { label: "Mise en quarantaine", cls: "text-amber-300 bg-amber-400/10 ring-amber-400/25", dot: "bg-amber-400" },
  SYNC_REQUESTED: { label: "Synchronisation", cls: "text-sky-300 bg-sky-400/10 ring-sky-400/25", dot: "bg-sky-400" },
};

export function LogBadge({ type }: { type: LogType }) {
  const meta = LOG_META[type] ?? { label: type, cls: "text-zinc-300 bg-white/[0.05] ring-white/10" };
  return <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap ${meta.cls}`}>{meta.label}</span>;
}

export function CopyButton({ value, label = "Copier" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* presse-papiers refusé par le navigateur */
        }
      }}
      className={`m2-btn-ghost !px-2.5 !py-1.5 !rounded-lg text-xs shrink-0 ${copied ? "!text-emerald-300 !border-emerald-500/40" : ""}`}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? "Copié" : label}
    </button>
  );
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** « il y a 12 s », « il y a 3 min »… pour les listes qui se rafraîchissent. */
export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `il y a ${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.round(h / 24)} j`;
}

export function money(amount: number | null | undefined, currency: string | null | undefined): string {
  if (amount == null) return "—";
  return `${amount.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${currency ?? ""}`.trim();
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="p-4 rounded-2xl bg-rose-500/[0.07] border border-rose-500/25 text-rose-200 text-sm flex items-center justify-between gap-3">
      <span className="flex items-center gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
        {message}
      </span>
      {onRetry && (
        <button onClick={onRetry} className="m2-btn-ghost !py-1.5 !px-3 text-xs">
          Réessayer
        </button>
      )}
    </div>
  );
}

export function Spinner({ label = "Chargement…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-zinc-500 text-sm py-12 justify-center">
      <span className="w-4 h-4 rounded-full border-2 border-white/10 border-t-brand-500 animate-spin" />
      {label}
    </div>
  );
}

/** Bloc squelette pendant le premier chargement. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-white/[0.04] border border-white/[0.05] ${className}`} />;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div data-anim className="flex flex-col md:flex-row md:items-end justify-between gap-5">
      <div className="min-w-0">
        {eyebrow && <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-400 mb-2">{eyebrow}</div>}
        <h1 className="text-3xl font-semibold tracking-tight m2-gradient-text">{title}</h1>
        {description && <p className="text-sm text-zinc-400 mt-2 max-w-2xl leading-relaxed">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3 shrink-0">{actions}</div>}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-72">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 pointer-events-none" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="m2-input !py-2 !pl-9 !pr-8" />
      {value && (
        <button onClick={() => onChange("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-white" aria-label="Effacer">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, hint, action }: { icon: LucideIcon; title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      <div className="mx-auto w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
        <Icon className="w-5 h-5 text-zinc-500" />
      </div>
      <p className="mt-4 text-zinc-200 font-medium">{title}</p>
      {hint && <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">{hint}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export type ToastKind = "success" | "error" | "info";
export type ToastMsg = { kind: ToastKind; text: string } | null;

export function Toast({ toast, onClose }: { toast: ToastMsg; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 4500);
    return () => clearTimeout(t);
  }, [toast, onClose]);
  if (!toast) return null;
  const meta = {
    success: { icon: CheckCircle2, cls: "text-emerald-400" },
    error: { icon: AlertTriangle, cls: "text-rose-400" },
    info: { icon: Info, cls: "text-sky-400" },
  }[toast.kind];
  const Icon = meta.icon;
  return (
    <div
      role="status"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 pl-4 pr-2 py-2.5 rounded-2xl bg-zinc-900/90 backdrop-blur-xl border border-white/10 text-sm text-zinc-100 shadow-2xl shadow-black/60 max-w-[calc(100vw-2rem)]"
    >
      <Icon className={`w-4 h-4 shrink-0 ${meta.cls}`} />
      <span>{toast.text}</span>
      <button onClick={onClose} className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5" aria-label="Fermer">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

/** Ferme une fenêtre ou un tiroir avec la touche Échap. */
export function useEscape(onEscape: () => void) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => e.key === "Escape" && onEscape();
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onEscape]);
}
