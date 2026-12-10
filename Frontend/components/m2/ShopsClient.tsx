"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Globe,
  Inbox,
  KeyRound,
  PackageCheck,
  PackageX,
  Plus,
  Radio,
  ShieldCheck,
  ShieldAlert,
  Store,
  Webhook,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  M2Error,
  m2,
  rememberSecret,
  type OrderStatus,
  type Platform,
  type ReceivedOrder,
  type Shop,
  type ShopConnected,
} from "@/lib/m2";
import { CountUp, useEnter, useIntro } from "./motion";
import {
  CopyButton,
  EmptyState,
  ErrorBanner,
  PageHeader,
  PlatformBadge,
  STATUSES,
  STATUS_META,
  SearchInput,
  ShopAvatar,
  Skeleton,
  StatusBar,
  timeAgo,
  useEscape,
} from "./ui";

type Counts = Record<OrderStatus, number>;
const EMPTY: Counts = { RECEIVED: 0, IMPORTED: 0, REJECTED: 0, QUARANTINED: 0 };

const KPI_ICON: Record<OrderStatus, LucideIcon> = {
  RECEIVED: Inbox,
  IMPORTED: PackageCheck,
  REJECTED: PackageX,
  QUARANTINED: ShieldAlert,
};
const KPI_HINT: Record<OrderStatus, string> = {
  RECEIVED: "en cours de vérification",
  IMPORTED: "transmises à M3",
  REJECTED: "SKU inconnu ou rupture",
  QUARANTINED: "M1 indisponible, à rejouer",
};

function countByStatus(orders: ReceivedOrder[]): Counts {
  const counts = { ...EMPTY };
  orders.forEach((o) => (counts[o.status] += 1));
  return counts;
}

export default function ShopsClient() {
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [counts, setCounts] = useState<Record<string, Counts>>({});
  const [lastOrder, setLastOrder] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [created, setCreated] = useState<ShopConnected | null>(null);
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<Platform | "ALL">("ALL");

  const load = useCallback(async () => {
    try {
      const list = await m2<Shop[]>("integrations/shops");
      setShops(list);
      setError(null);
      const orders = await Promise.all(
        list.map((shop) => m2<ReceivedOrder[]>(`integrations/shops/${shop.id}/orders`).catch(() => [] as ReceivedOrder[]))
      );
      setCounts(Object.fromEntries(list.map((shop, i) => [shop.id, countByStatus(orders[i])])));
      setLastOrder(
        Object.fromEntries(
          list.map((shop, i) => [shop.id, orders[i].map((o) => o.receivedAt).sort().at(-1)])
        )
      );
    } catch (e) {
      setError(e instanceof M2Error ? e.message : "Erreur inattendue");
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000); // les commandes arrivent par webhook : on rafraîchit
    return () => clearInterval(timer);
  }, [load]);

  const totals = Object.values(counts).reduce(
    (acc, c) => ({
      RECEIVED: acc.RECEIVED + c.RECEIVED,
      IMPORTED: acc.IMPORTED + c.IMPORTED,
      REJECTED: acc.REJECTED + c.REJECTED,
      QUARANTINED: acc.QUARANTINED + c.QUARANTINED,
    }),
    EMPTY
  );
  const grandTotal = STATUSES.reduce((s, k) => s + totals[k], 0);
  const successRate = grandTotal === 0 ? null : Math.round((totals.IMPORTED / grandTotal) * 100);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (shops ?? []).filter(
      (s) => (platform === "ALL" || s.platform === platform) && (!q || s.name.toLowerCase().includes(q) || s.domain.toLowerCase().includes(q))
    );
  }, [shops, query, platform]);

  const root = useEnter<HTMLDivElement>();
  const openForm = () => {
    setShowForm(true);
    setCreated(null);
  };

  return (
    <div ref={root} className="space-y-10">
      <PageHeader
        eyebrow="Intégration Service · M2"
        title="Boutiques connectées"
        description="Chaque boutique envoie ses commandes par webhook signé. M2 vérifie la signature, contrôle le stock auprès de M1, puis publie la commande sur RabbitMQ pour la confirmation téléphonique (M3)."
        actions={
          <button onClick={openForm} className="m2-btn-primary">
            <Plus className="w-4 h-4" />
            Connecter une boutique
          </button>
        }
      />

      <Pipeline />

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {STATUSES.map((status) => {
          const Icon = KPI_ICON[status];
          const share = grandTotal === 0 ? 0 : Math.round((totals[status] / grandTotal) * 100);
          return (
            <div key={status} data-anim className="m2-panel relative overflow-hidden p-5">
              <div className={`pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-gradient-to-br ${STATUS_META[status].glow} to-transparent blur-2xl`} />
              <div className="relative flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">{STATUS_META[status].label}</span>
                <span className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/[0.07] flex items-center justify-center">
                  <Icon className="w-4 h-4 text-zinc-300" />
                </span>
              </div>
              <div className="relative text-4xl font-semibold text-white mt-3 tabular-nums tracking-tight">
                <CountUp value={totals[status]} />
              </div>
              <div className="relative mt-3 flex items-center gap-2">
                <div className="h-1 flex-1 rounded-full bg-white/[0.06] overflow-hidden">
                  <div className={`h-full ${STATUS_META[status].bar} transition-all duration-700`} style={{ width: `${share}%` }} />
                </div>
                <span className="text-[11px] text-zinc-500 tabular-nums w-8 text-right">{share}%</span>
              </div>
              <p className="relative text-[11px] text-zinc-500 mt-2">{KPI_HINT[status]}</p>
            </div>
          );
        })}
      </section>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <section className="space-y-4">
        <div data-anim className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-white whitespace-nowrap">Vos boutiques</h2>
            {shops && <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-xs text-zinc-400 tabular-nums">{shops.length}</span>}
            {successRate !== null && (
              <span className="hidden xl:inline-flex items-center gap-1.5 text-xs text-zinc-500 whitespace-nowrap">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                {successRate}% des commandes importées
              </span>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/[0.07]">
              {(["ALL", "SHOPIFY", "WOOCOMMERCE"] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPlatform(p)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition ${platform === p ? "bg-white/[0.09] text-white" : "text-zinc-400 hover:text-white"}`}
                >
                  {p === "ALL" ? "Toutes" : p === "SHOPIFY" ? "Shopify" : "WooCommerce"}
                </button>
              ))}
            </div>
            <SearchInput value={query} onChange={setQuery} placeholder="Rechercher nom ou domaine…" />
          </div>
        </div>

        {shops === null && !error && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-52" />
            ))}
          </div>
        )}

        {shops && shops.length === 0 && (
          <div className="m2-panel border-dashed">
            <EmptyState
              icon={Store}
              title="Aucune boutique connectée"
              hint="Connectez une boutique Shopify ou WooCommerce : M2 vous donnera l'URL du webhook et le secret de signature."
              action={
                <button onClick={openForm} className="m2-btn-primary">
                  <Plus className="w-4 h-4" />
                  Connecter une boutique
                </button>
              }
            />
          </div>
        )}

        {shops && shops.length > 0 && visible.length === 0 && (
          <div className="m2-panel">
            <EmptyState icon={Store} title="Aucune boutique ne correspond" hint="Modifiez la recherche ou le filtre de plateforme." />
          </div>
        )}

        {visible.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {visible.map((shop) => {
              const c = counts[shop.id] ?? EMPTY;
              const total = STATUSES.reduce((s, k) => s + c[k], 0);
              return (
                <Link
                  key={shop.id}
                  data-anim
                  href={`/integrations/shops/${shop.id}`}
                  className="group m2-panel m2-panel-hover p-5 flex flex-col gap-5 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/30"
                >
                  <div className="flex items-start gap-3.5">
                    <ShopAvatar name={shop.name} platform={shop.platform} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-semibold text-white truncate">{shop.name}</h3>
                        <span
                          className={`shrink-0 w-2 h-2 rounded-full ${shop.active ? "bg-emerald-400 shadow-[0_0_10px] shadow-emerald-400/70" : "bg-zinc-600"}`}
                          title={shop.active ? "Active" : "Désactivée"}
                        />
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5 flex items-center gap-1.5 truncate">
                        <Globe className="w-3 h-3 shrink-0" />
                        {shop.domain}
                      </p>
                      <div className="mt-2">
                        <PlatformBadge platform={shop.platform} />
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between mb-2">
                      <span className="text-xs text-zinc-500">Commandes</span>
                      <span className="text-sm font-semibold text-white tabular-nums">{total}</span>
                    </div>
                    <StatusBar counts={c} />
                    <div className="grid grid-cols-4 gap-1 mt-3">
                      {STATUSES.map((status) => (
                        <div key={status} className="flex items-center gap-1.5 text-[11px] text-zinc-400" title={STATUS_META[status].label}>
                          <span className={`w-1.5 h-1.5 rounded-full ${STATUS_META[status].dot}`} />
                          <span className="tabular-nums text-zinc-200 font-medium">{c[status]}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-zinc-500 pt-4 border-t border-white/[0.06]">
                    <span className="flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5" />
                      {lastOrder[shop.id] ? `Dernière commande ${timeAgo(lastOrder[shop.id])}` : "Aucune commande reçue"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-brand-300 font-medium group-hover:gap-2 transition-all">
                      Ouvrir <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {showForm && (
        <ConnectDialog
          created={created}
          onClose={() => {
            setShowForm(false);
            setCreated(null);
          }}
          onCreated={(result) => {
            rememberSecret(result.shop.id, result.webhookSecret);
            setCreated(result);
            load();
          }}
        />
      )}
    </div>
  );
}

/** Le parcours d'une commande, pour expliquer M2 en un coup d'œil. */
function Pipeline() {
  const steps: { icon: LucideIcon; title: string; text: string }[] = [
    { icon: Store, title: "Boutique", text: "Shopify ou WooCommerce" },
    { icon: Webhook, title: "Webhook signé", text: "HMAC-SHA256 vérifié" },
    { icon: Boxes, title: "Stock M1", text: "SKU et quantités (Feign)" },
    { icon: Radio, title: "RabbitMQ", text: "orders.imported" },
    { icon: PackageCheck, title: "M3", text: "confirmation d'appel" },
  ];
  return (
    <section data-anim className="m2-panel p-2">
      <ol className="grid grid-cols-2 sm:grid-cols-5 gap-1">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="relative flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-white/[0.03] transition">
            <span className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-brand-500/20 to-indigo-500/10 border border-white/[0.08] flex items-center justify-center">
              <Icon className="w-4 h-4 text-orange-300" />
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-zinc-100">
                <span className="text-zinc-600 mr-1 tabular-nums">{i + 1}.</span>
                {title}
              </span>
              <span className="block text-[11px] text-zinc-500 truncate">{text}</span>
            </span>
            {i < steps.length - 1 && <ArrowRight className="hidden sm:block absolute -right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-700 z-10" />}
          </li>
        ))}
      </ol>
    </section>
  );
}

function ConnectDialog({
  created,
  onClose,
  onCreated,
}: {
  created: ShopConnected | null;
  onClose: () => void;
  onCreated: (result: ShopConnected) => void;
}) {
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<Platform>("SHOPIFY");
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = useIntro({ scale: 0.94, y: 24, opacity: 0 });
  useEscape(onClose);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onCreated(await m2<ShopConnected>("integrations/shops", { method: "POST", body: JSON.stringify({ name, platform, domain }) }));
    } catch (err) {
      setError(err instanceof M2Error ? err.message : "Erreur inattendue");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md" onClick={onClose}>
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-title"
        className="w-full max-w-lg rounded-3xl bg-zinc-900/95 border border-white/10 shadow-2xl shadow-black max-h-[90vh] overflow-y-auto m2-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-6 pt-6 pb-4">
          <div className="flex items-center gap-3">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                created ? "bg-emerald-500/10 border-emerald-500/30" : "bg-brand-500/10 border-brand-500/30"
              }`}
            >
              {created ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <Store className="w-5 h-5 text-brand-400" />}
            </span>
            <div>
              <h2 id="connect-title" className="font-semibold text-white">
                {created ? "Boutique connectée" : "Connecter une boutique"}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">{created ? "Dernière étape : configurer le webhook" : "Étape 1 sur 2 : informations de la boutique"}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5" aria-label="Fermer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {created ? (
          <div className="px-6 pb-6 space-y-5">
            <p className="text-sm text-zinc-300">
              <strong className="text-white">{created.shop.name}</strong> est prête. Renseignez ces valeurs dans l&apos;administration de la boutique :
            </p>

            <Field label="URL du webhook" value={created.shop.webhookUrl} />
            <Field label={`En-tête de signature (${created.shop.platform === "SHOPIFY" ? "Shopify" : "WooCommerce"})`} value={created.shop.signatureHeader} />
            <Field label="Secret de signature" value={created.webhookSecret} secret />

            <div className="p-3.5 rounded-xl bg-amber-400/[0.07] border border-amber-400/20 text-amber-200/90 text-xs flex gap-2.5 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                Le secret n&apos;est affiché qu&apos;une seule fois : M2 ne le renvoie plus. Copiez-le maintenant. Il reste mémorisé pour cet onglet seulement, afin de
                tester les webhooks.
              </span>
            </div>

            <div className="flex justify-end gap-3 pt-1">
              <button onClick={onClose} className="m2-btn-ghost">
                Fermer
              </button>
              <Link href={`/integrations/shops/${created.shop.id}`} className="m2-btn-primary">
                Ouvrir la boutique
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="px-6 pb-6 space-y-5">
            <div>
              <span className="m2-label">Plateforme</span>
              <div className="grid grid-cols-2 gap-3">
                {(["SHOPIFY", "WOOCOMMERCE"] as Platform[]).map((p) => (
                  <button
                    type="button"
                    key={p}
                    onClick={() => setPlatform(p)}
                    aria-pressed={platform === p}
                    className={`text-left p-3.5 rounded-2xl border transition ${
                      platform === p ? "bg-brand-500/10 border-brand-500/50 ring-4 ring-brand-500/10" : "bg-black/30 border-white/10 hover:border-white/20"
                    }`}
                  >
                    <PlatformBadge platform={p} />
                    <div className="text-[11px] text-zinc-500 mt-2">
                      {p === "SHOPIFY" ? "En-tête X-Shopify-Hmac-Sha256" : "En-tête X-WC-Webhook-Signature"}
                    </div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="m2-label" htmlFor="shop-name">
                Nom de la boutique
              </label>
              <input
                id="shop-name"
                required
                autoFocus
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="DropFlow Tunis"
                className="m2-input"
              />
            </div>
            <div>
              <label className="m2-label" htmlFor="shop-domain">
                Domaine
              </label>
              <input
                id="shop-domain"
                required
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder={platform === "SHOPIFY" ? "dropflow-tunis.myshopify.com" : "boutique.tn"}
                className="m2-input font-mono"
              />
            </div>
            {error && <ErrorBanner message={error} />}
            <div className="flex justify-end gap-3 pt-1">
              <button type="button" onClick={onClose} className="m2-btn-ghost">
                Annuler
              </button>
              <button disabled={busy || !name.trim() || !domain.trim()} className="m2-btn-primary">
                {busy ? (
                  <>
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    Connexion…
                  </>
                ) : (
                  "Connecter"
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function Field({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  return (
    <div>
      <div className="m2-label flex items-center gap-1.5">
        {secret && <KeyRound className="w-3.5 h-3.5 text-brand-400" />}
        {label}
      </div>
      <div className="flex items-center gap-2">
        <code className={`m2-code ${secret ? "!text-orange-200 !border-brand-500/30" : ""}`} title={value}>
          {value}
        </code>
        <CopyButton value={value} />
      </div>
    </div>
  );
}
