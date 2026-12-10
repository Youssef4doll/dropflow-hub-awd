"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Globe, KeyRound, Plus, Store, X } from "lucide-react";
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
import { CountUp, RollLabel, useEnter, useFlipPill, useIntro } from "./motion";
import {
  ArrowChip,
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

const KPI_HINT: Record<OrderStatus, string> = {
  RECEIVED: "En cours de vérification par M1",
  IMPORTED: "Publiées sur RabbitMQ pour M3",
  REJECTED: "SKU inconnu ou stock insuffisant",
  QUARANTINED: "M1 indisponible, à rejouer",
};

const PIPELINE = [
  { title: "Boutique", text: "Shopify ou WooCommerce envoie la commande" },
  { title: "Webhook signé", text: "Signature HMAC-SHA256 vérifiée par M2" },
  { title: "Stock M1", text: "SKU et quantités contrôlés (OpenFeign)" },
  { title: "RabbitMQ", text: "Événement orders.imported publié" },
  { title: "M3", text: "Confirmation téléphonique de la commande" },
];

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
      setLastOrder(Object.fromEntries(list.map((shop, i) => [shop.id, orders[i].map((o) => o.receivedAt).sort().at(-1)])));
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
  const successRate = grandTotal === 0 ? 0 : Math.round((totals.IMPORTED / grandTotal) * 100);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (shops ?? []).filter(
      (s) => (platform === "ALL" || s.platform === platform) && (!q || s.name.toLowerCase().includes(q) || s.domain.toLowerCase().includes(q))
    );
  }, [shops, query, platform]);

  const root = useEnter<HTMLDivElement>();
  const filters = useFlipPill<HTMLDivElement>([platform, shops === null]);
  const openForm = () => {
    setShowForm(true);
    setCreated(null);
  };

  return (
    <div ref={root} className="flex flex-col gap-[4em]">
      <PageHeader
        eyebrow="Integration Service · M2"
        title="Boutiques connectées"
        description="Chaque boutique envoie ses commandes par webhook signé. M2 vérifie la signature, contrôle le stock auprès de M1, puis publie la commande sur RabbitMQ pour la confirmation téléphonique."
        actions={
          <button onClick={openForm} className="df-btn is--lime">
            <Plus className="df-btn__icon" strokeWidth={1.75} />
            <RollLabel>Connecter une boutique</RollLabel>
          </button>
        }
      />

      {/* Bento : parcours (sombre) + commandes importées (violet) + trois statuts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-[0.75em]">
        <div data-reveal className="df-card is--dark lg:col-span-7 p-[2em] flex flex-col gap-[2em]">
          <div className="flex items-center justify-between">
            <span className="df-eyebrow is--lime">Parcours d&apos;une commande</span>
            <span className="df-small df-mono">5 étapes</span>
          </div>
          <ol className="flex flex-col">
            {PIPELINE.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[3em_1fr] sm:grid-cols-[3em_10em_1fr] items-baseline gap-x-[1em] py-[0.875em] border-t border-[rgba(244,244,244,.1)]">
                <span className="df-mono text-[0.8125em] text-[#a1ff62]">{String(i + 1).padStart(2, "0")}</span>
                <span className="df-h-s">{step.title}</span>
                <span className="col-start-2 sm:col-start-3 text-[0.875em] text-[#b8b8b8]">{step.text}</span>
              </li>
            ))}
          </ol>
        </div>

        <div data-reveal className="df-card is--purple lg:col-span-5 p-[2em] flex flex-col justify-between gap-[2em] overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="df-eyebrow" style={{ color: "rgba(255,255,255,.75)" }}>
              Commandes importées
            </span>
            <span className="df-pill" style={{ background: "rgba(255,255,255,.14)", color: "#fff" }}>
              {successRate}% de réussite
            </span>
          </div>
          <div className="text-[8em] leading-[0.8] tracking-[-0.07em] font-medium tabular-nums">
            <CountUp value={totals.IMPORTED} />
          </div>
          <div className="flex flex-col gap-[0.75em]">
            <StatusBar counts={totals} dark />
            <span className="text-[0.875em]" style={{ color: "rgba(255,255,255,.75)" }}>
              sur {grandTotal} commande{grandTotal > 1 ? "s" : ""} reçue{grandTotal > 1 ? "s" : ""} · {KPI_HINT.IMPORTED}
            </span>
          </div>
        </div>

        {(["RECEIVED", "REJECTED", "QUARANTINED"] as OrderStatus[]).map((status) => (
          <div key={status} data-reveal className="df-card lg:col-span-4 p-[1.5em] flex flex-col gap-[1.5em]">
            <div className="flex items-center justify-between">
              <span className="df-eyebrow">{STATUS_META[status].label}</span>
              <span className="w-[0.625em] h-[0.625em] rounded-full" style={{ background: STATUS_META[status].color }} />
            </div>
            <div className="text-[3.5em] leading-[0.9] tracking-[-0.06em] font-medium tabular-nums">
              <CountUp value={totals[status]} />
            </div>
            <span className="df-small">{KPI_HINT[status]}</span>
          </div>
        ))}
      </section>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <section className="flex flex-col gap-[1.5em]">
        <div data-reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-[1em] pb-[1.25em] border-b border-[#e1e1e1]">
          <div className="flex items-baseline gap-[0.75em]">
            <h2 className="df-h-l">Vos boutiques</h2>
            {shops && <span className="df-mono text-[0.875em] text-[#817f7f]">({String(shops.length).padStart(2, "0")})</span>}
          </div>
          <div className="flex flex-col sm:flex-row gap-[0.5em]">
            <div ref={filters} className="df-seg is--light" role="tablist" aria-label="Plateforme">
              <span data-flip-bg className="df-seg__bg" />
              {(["ALL", "SHOPIFY", "WOOCOMMERCE"] as const).map((p) => (
                <button
                  key={p}
                  role="tab"
                  aria-selected={platform === p}
                  data-flip-item
                  data-flip-active={platform === p ? "" : undefined}
                  onClick={() => setPlatform(p)}
                  className="df-seg__item"
                >
                  <span className="df-seg__label">{p === "ALL" ? "Toutes" : p === "SHOPIFY" ? "Shopify" : "WooCommerce"}</span>
                </button>
              ))}
            </div>
            <SearchInput value={query} onChange={setQuery} placeholder="Nom ou domaine…" />
          </div>
        </div>

        {shops === null && !error && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-[0.75em]">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[16em]" />
            ))}
          </div>
        )}

        {shops && shops.length === 0 && (
          <div className="df-card">
            <EmptyState
              icon={Store}
              title="Aucune boutique connectée"
              hint="Connectez une boutique Shopify ou WooCommerce : M2 vous donnera l'URL du webhook et le secret de signature."
              action={
                <button onClick={openForm} className="df-btn is--lime">
                  <Plus className="df-btn__icon" />
                  <RollLabel>Connecter une boutique</RollLabel>
                </button>
              }
            />
          </div>
        )}

        {shops && shops.length > 0 && visible.length === 0 && (
          <div className="df-card">
            <EmptyState icon={Store} title="Aucune boutique ne correspond" hint="Modifiez la recherche ou le filtre de plateforme." />
          </div>
        )}

        {visible.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-[0.75em]">
            {visible.map((shop) => {
              const c = counts[shop.id] ?? EMPTY;
              const total = STATUSES.reduce((s, k) => s + c[k], 0);
              return (
                <Link key={shop.id} data-reveal href={`/integrations/shops/${shop.id}`} className="df-card is--link p-[1.5em] flex flex-col gap-[1.75em]">
                  <div className="flex items-start justify-between gap-[1em]">
                    <ShopAvatar name={shop.name} platform={shop.platform} />
                    <ArrowChip />
                  </div>

                  <div className="flex flex-col gap-[0.5em] min-w-0">
                    <h3 className="df-h-m truncate">{shop.name}</h3>
                    <p className="df-small flex items-center gap-[0.375em] truncate">
                      <Globe className="w-[0.875em] h-[0.875em] shrink-0" strokeWidth={1.5} />
                      <span className="df-mono truncate">{shop.domain}</span>
                    </p>
                    <div className="flex items-center gap-[0.375em] pt-[0.25em]">
                      <PlatformBadge platform={shop.platform} />
                      <span className={`df-pill ${shop.active ? "is--imported" : "is--neutral"}`}>
                        <span className="df-pill__dot" />
                        {shop.active ? "Active" : "Désactivée"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-[0.75em] mt-auto">
                    <div className="flex items-baseline justify-between">
                      <span className="df-eyebrow">Commandes</span>
                      <span className="df-mono text-[0.875em]">{total}</span>
                    </div>
                    <StatusBar counts={c} />
                    <div className="grid grid-cols-4 gap-[0.5em]">
                      {STATUSES.map((status) => (
                        <div key={status} className="flex items-center gap-[0.375em] text-[0.8125em]" title={STATUS_META[status].label}>
                          <span className="w-[0.5em] h-[0.5em] rounded-full" style={{ background: STATUS_META[status].color }} />
                          <span className="df-mono">{c[status]}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <hr className="df-hr" />
                  <span className="df-small">{lastOrder[shop.id] ? `Dernière commande ${timeAgo(lastOrder[shop.id])}` : "Aucune commande reçue"}</span>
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
  const card = useIntro<HTMLDivElement>({ y: "2em", autoAlpha: 0 });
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
    <>
      <div className="df-overlay" onClick={onClose} />
      <div className="df-dialog df-scroll" role="dialog" aria-modal="true" aria-labelledby="connect-title">
        <div ref={card}>
          <div className="flex items-start justify-between gap-[1em] p-[1.75em_1.75em_1.25em]">
            <div className="flex flex-col gap-[0.75em]">
              <span className={`df-eyebrow ${created ? "is--lime" : "is--purple"}`}>{created ? "Étape 2 sur 2" : "Étape 1 sur 2"}</span>
              <h2 id="connect-title" className="df-h-m">
                {created ? "Boutique connectée" : "Connecter une boutique"}
              </h2>
            </div>
            <button onClick={onClose} className="df-iconbtn" aria-label="Fermer (Échap)">
              <X className="w-[1em] h-[1em]" />
            </button>
          </div>
          <hr className="df-hr" />

          {created ? (
            <div className="p-[1.75em] flex flex-col gap-[1.25em]">
              <p className="df-p flex items-center gap-[0.5em]">
                <CheckCircle2 className="w-[1.125em] h-[1.125em] text-[#57c900] shrink-0" />
                <span>
                  <strong className="font-medium text-[#201d1d]">{created.shop.name}</strong> est prête : renseignez ces valeurs dans la boutique.
                </span>
              </p>
              <Field label="URL du webhook" value={created.shop.webhookUrl} />
              <Field label={`En-tête de signature (${created.shop.platform === "SHOPIFY" ? "Shopify" : "WooCommerce"})`} value={created.shop.signatureHeader} />
              <Field label="Secret de signature" value={created.webhookSecret} secret />
              <div className="flex gap-[0.75em] p-[1em] rounded-[0.5em] text-[0.8125em] leading-[1.5]" style={{ background: "#fff4d6", color: "#6b4a00" }}>
                <AlertTriangle className="w-[1.25em] h-[1.25em] shrink-0" />
                <span>
                  Le secret n&apos;est affiché qu&apos;une seule fois : M2 ne le renvoie plus. Copiez-le maintenant. Il reste mémorisé pour cet onglet seulement,
                  afin de tester les webhooks.
                </span>
              </div>
              <div className="flex justify-end gap-[0.5em] pt-[0.5em]">
                <button onClick={onClose} className="df-btn is--ghost">
                  <RollLabel>Fermer</RollLabel>
                </button>
                <Link href={`/integrations/shops/${created.shop.id}`} className="df-btn is--lime">
                  <RollLabel>Ouvrir la boutique</RollLabel>
                  <ArrowRight className="df-btn__icon" />
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="p-[1.75em] flex flex-col gap-[1.5em]">
              <div>
                <span className="df-label">Plateforme</span>
                <div className="grid grid-cols-2 gap-[0.5em]">
                  {(["SHOPIFY", "WOOCOMMERCE"] as Platform[]).map((p) => (
                    <button type="button" key={p} onClick={() => setPlatform(p)} aria-pressed={platform === p} className="df-choice flex flex-col gap-[0.75em]">
                      <PlatformBadge platform={p} />
                      <span className="df-small df-mono">{p === "SHOPIFY" ? "X-Shopify-Hmac-Sha256" : "X-WC-Webhook-Signature"}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="df-label" htmlFor="shop-name">
                  Nom de la boutique
                </label>
                <input id="shop-name" required autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="DropFlow Tunis" className="df-input" />
              </div>
              <div>
                <label className="df-label" htmlFor="shop-domain">
                  Domaine
                </label>
                <input
                  id="shop-domain"
                  required
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder={platform === "SHOPIFY" ? "dropflow-tunis.myshopify.com" : "boutique.tn"}
                  className="df-input df-mono"
                />
              </div>
              {error && <ErrorBanner message={error} />}
              <div className="flex justify-end gap-[0.5em] pt-[0.5em]">
                <button type="button" onClick={onClose} className="df-btn is--ghost">
                  <RollLabel>Annuler</RollLabel>
                </button>
                <button disabled={busy || !name.trim() || !domain.trim()} className="df-btn is--lime">
                  {busy ? <span className="w-[1em] h-[1em] rounded-full border-2 border-black/20 border-t-black animate-spin" /> : <Store className="df-btn__icon" />}
                  <RollLabel>{busy ? "Connexion…" : "Connecter"}</RollLabel>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </>
  );
}

function Field({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  return (
    <div>
      <div className="df-label flex items-center gap-[0.375em]">
        {secret && <KeyRound className="w-[1.1em] h-[1.1em]" />}
        {label}
      </div>
      <div className="flex items-center gap-[0.5em]">
        <code className="df-code" title={value} style={secret ? { background: "#f1ffe6", borderColor: "#c9f5a8" } : undefined}>
          {value}
        </code>
        <CopyButton value={value} />
      </div>
    </div>
  );
}
