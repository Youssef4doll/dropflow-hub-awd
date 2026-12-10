"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Eye, EyeOff, FlaskConical, Globe, Inbox, KeyRound, ListOrdered, Power, RefreshCw, ScrollText, Send, ShieldX, X } from "lucide-react";
import {
  M2Error,
  SAMPLE_PRESETS,
  buildSample,
  m2,
  recallSecret,
  sendWebhook,
  signBase64,
  type IntegrationLog,
  type OrderStatus,
  type ReceivedOrder,
  type ReceivedOrderDetail,
  type Shop,
  type SyncResult,
  type WebhookResponse,
} from "@/lib/m2";
import { useEnter, useIntro } from "./motion";
import { Timeline } from "./GlobalLogs";
import {
  CopyButton,
  EmptyState,
  ErrorBanner,
  PlatformBadge,
  STATUS_META,
  SearchInput,
  ShopAvatar,
  Skeleton,
  Spinner,
  StatusBadge,
  StatusBar,
  Toast,
  dateTime,
  money,
  timeAgo,
  useEscape,
  type ToastMsg,
} from "./ui";

type Tab = "orders" | "logs" | "test";
type Filter = OrderStatus | "ALL";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "ALL", label: "Toutes" },
  { id: "RECEIVED", label: "Reçues" },
  { id: "IMPORTED", label: "Importées" },
  { id: "REJECTED", label: "Refusées" },
  { id: "QUARANTINED", label: "Quarantaine" },
];

export default function ShopDetail({ shopId }: { shopId: string }) {
  const [shop, setShop] = useState<Shop | null>(null);
  const [orders, setOrders] = useState<ReceivedOrder[]>([]);
  const [logs, setLogs] = useState<IntegrationLog[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("orders");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMsg>(null);
  const [syncing, setSyncing] = useState(false);
  const closeToast = useCallback(() => setToast(null), []);
  const root = useEnter<HTMLDivElement>();

  const load = useCallback(async () => {
    try {
      const [s, o, l] = await Promise.all([
        m2<Shop>(`integrations/shops/${shopId}`),
        m2<ReceivedOrder[]>(`integrations/shops/${shopId}/orders`),
        m2<IntegrationLog[]>(`integrations/shops/${shopId}/logs`),
      ]);
      setShop(s);
      setOrders(o);
      setLogs(l);
      setError(null);
    } catch (e) {
      setError(e instanceof M2Error ? e.message : "Erreur inattendue");
    }
  }, [shopId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { ALL: orders.length, RECEIVED: 0, IMPORTED: 0, REJECTED: 0, QUARANTINED: 0 };
    orders.forEach((o) => (c[o.status] += 1));
    return c;
  }, [orders]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter(
      (o) =>
        (filter === "ALL" || o.status === filter) &&
        (!q ||
          o.externalOrderId.toLowerCase().includes(q) ||
          (o.normalized?.customerName ?? "").toLowerCase().includes(q) ||
          (o.normalized?.shippingCity ?? "").toLowerCase().includes(q))
    );
  }, [orders, filter, query]);

  async function toggleActive() {
    if (!shop) return;
    try {
      setShop(await m2<Shop>(`integrations/shops/${shop.id}`, { method: "PATCH", body: JSON.stringify({ active: !shop.active }) }));
      setToast(
        shop.active
          ? { kind: "info", text: "Boutique désactivée : ses webhooks seront refusés (409)." }
          : { kind: "success", text: "Boutique réactivée." }
      );
    } catch (e) {
      setToast({ kind: "error", text: e instanceof M2Error ? e.message : "Erreur inattendue" });
    }
  }

  async function sync() {
    setSyncing(true);
    try {
      const result = await m2<SyncResult>(`integrations/shops/${shopId}/sync`, { method: "POST" });
      setToast(
        result.replayed === 0
          ? { kind: "info", text: "Rien à rejouer : aucune commande en quarantaine." }
          : { kind: "success", text: `${result.replayed} commande(s) renvoyée(s) pour import.` }
      );
      load();
    } catch (e) {
      setToast({ kind: "error", text: e instanceof M2Error ? e.message : "Erreur inattendue" });
    } finally {
      setSyncing(false);
    }
  }

  if (error && !shop) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorBanner message={error} onRetry={load} />
      </div>
    );
  }
  if (!shop) {
    return (
      <div className="space-y-6">
        <BackLink />
        <Skeleton className="h-28" />
        <Skeleton className="h-40" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  const TABS = [
    { id: "orders", label: "Commandes", icon: ListOrdered, count: orders.length },
    { id: "logs", label: "Journal", icon: ScrollText, count: logs.length },
    { id: "test", label: "Tester un webhook", icon: FlaskConical, count: null },
  ] as const;

  return (
    <div ref={root} className="space-y-8">
      <BackLink />

      <section data-anim className="m2-panel relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full bg-brand-500/10 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <ShopAvatar name={shop.name} platform={shop.platform} size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-semibold tracking-tight text-white truncate">{shop.name}</h1>
                <PlatformBadge platform={shop.platform} />
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ring-1 ring-inset ${
                    shop.active ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25" : "bg-white/[0.04] text-zinc-400 ring-white/10"
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${shop.active ? "bg-emerald-400 animate-pulse" : "bg-zinc-500"}`} />
                  {shop.active ? "Active" : "Désactivée"}
                </span>
              </div>
              <p className="text-sm text-zinc-400 mt-1.5 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                <span className="font-mono text-xs">{shop.domain}</span>
                <span className="text-zinc-600">·</span>
                <span className="text-xs text-zinc-500">connectée le {dateTime(shop.createdAt).slice(0, 5)}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={sync}
              disabled={syncing}
              className="m2-btn !text-amber-200 bg-amber-400/10 border border-amber-400/25 hover:bg-amber-400/15"
              title="Rejoue les commandes en quarantaine (M1 était indisponible)"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              Synchroniser
              {counts.QUARANTINED > 0 && (
                <span className="px-1.5 rounded-md bg-amber-400/20 text-[11px] tabular-nums">{counts.QUARANTINED}</span>
              )}
            </button>
            <button onClick={toggleActive} className={`m2-btn-ghost ${shop.active ? "hover:!text-rose-200 hover:!border-rose-500/40" : ""}`}>
              <Power className="w-4 h-4" />
              {shop.active ? "Désactiver" : "Réactiver"}
            </button>
          </div>
        </div>

        <div className="relative mt-6 pt-5 border-t border-white/[0.06] grid grid-cols-2 sm:grid-cols-4 gap-4">
          {(["RECEIVED", "IMPORTED", "REJECTED", "QUARANTINED"] as OrderStatus[]).map((s) => (
            <button
              key={s}
              onClick={() => {
                setTab("orders");
                setFilter(s);
              }}
              className="text-left group"
            >
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 group-hover:text-zinc-300 transition">
                <span className={`w-1.5 h-1.5 rounded-full ${STATUS_META[s].dot}`} />
                {STATUS_META[s].label}
              </div>
              <div className="text-2xl font-semibold text-white tabular-nums mt-1">{counts[s]}</div>
            </button>
          ))}
          <StatusBar counts={counts} className="col-span-2 sm:col-span-4" />
        </div>
      </section>

      <WebhookConfig shop={shop} />

      <div data-anim className="flex gap-1 p-1 rounded-2xl bg-white/[0.03] border border-white/[0.07] w-full sm:w-fit overflow-x-auto" role="tablist">
        {TABS.map(({ id, label, icon: Icon, count }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition ${
              tab === id ? "bg-white/[0.09] text-white shadow-[0_1px_0_0_rgba(255,255,255,0.08)_inset]" : "text-zinc-400 hover:text-white"
            }`}
          >
            <Icon className={`w-4 h-4 ${tab === id ? "text-brand-400" : ""}`} />
            {label}
            {count !== null && <span className="px-1.5 py-0.5 rounded-md bg-white/[0.06] text-[11px] text-zinc-300 tabular-nums">{count}</span>}
          </button>
        ))}
      </div>

      {tab === "orders" && (
        <OrdersTab
          orders={visible}
          counts={counts}
          filter={filter}
          setFilter={setFilter}
          query={query}
          setQuery={setQuery}
          onOpen={setOpenOrder}
          onTest={() => setTab("test")}
        />
      )}
      {tab === "logs" && <Timeline logs={logs} />}
      {tab === "test" && <WebhookTester shop={shop} onSent={load} onOpenOrders={() => setTab("orders")} />}

      {openOrder && <OrderDrawer orderId={openOrder} onClose={() => setOpenOrder(null)} />}

      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/integrations" className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white transition group">
      <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition" />
      Toutes les boutiques
    </Link>
  );
}

function WebhookConfig({ shop }: { shop: Shop }) {
  const [secret, setSecret] = useState("");
  const [reveal, setReveal] = useState(false);
  useEffect(() => setSecret(recallSecret(shop.id)), [shop.id]);

  return (
    <section data-anim className="m2-panel p-6 space-y-5">
      <div>
        <h2 className="text-sm font-semibold text-white">Configuration du webhook</h2>
        <p className="text-xs text-zinc-500 mt-0.5">À renseigner dans l&apos;administration {shop.platform === "SHOPIFY" ? "Shopify" : "WooCommerce"} (événement « commande créée »).</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ConfigRow label="URL du webhook" value={shop.webhookUrl} />
        <ConfigRow label="En-tête de signature (HMAC-SHA256, Base64)" value={shop.signatureHeader} />
      </div>
      <div>
        <div className="m2-label flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-brand-400" />
          Secret de signature
        </div>
        {secret ? (
          <div className="flex items-center gap-2">
            <code className="m2-code">{reveal ? secret : "•".repeat(Math.min(secret.length, 40))}</code>
            <button onClick={() => setReveal(!reveal)} className="m2-btn-ghost !p-2 !rounded-lg" aria-label={reveal ? "Masquer" : "Afficher"}>
              {reveal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <CopyButton value={secret} />
          </div>
        ) : (
          <p className="text-xs text-zinc-500 leading-relaxed">
            M2 n&apos;affiche le secret qu&apos;à la connexion de la boutique et ne le renvoie plus. Il n&apos;est pas mémorisé ici : saisissez-le dans l&apos;onglet
            « Tester un webhook » si vous l&apos;avez gardé.
          </p>
        )}
      </div>
    </section>
  );
}

function ConfigRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="m2-label">{label}</div>
      <div className="flex items-center gap-2">
        <code className="m2-code" title={value}>
          {value}
        </code>
        <CopyButton value={value} />
      </div>
    </div>
  );
}

function OrdersTab({
  orders,
  counts,
  filter,
  setFilter,
  query,
  setQuery,
  onOpen,
  onTest,
}: {
  orders: ReceivedOrder[];
  counts: Record<Filter, number>;
  filter: Filter;
  setFilter: (f: Filter) => void;
  query: string;
  setQuery: (q: string) => void;
  onOpen: (id: string) => void;
  onTest: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map(({ id, label }) => (
            <button key={id} onClick={() => setFilter(id)} className={`m2-chip ${filter === id ? "m2-chip-on" : "m2-chip-off"}`}>
              {id !== "ALL" && <span className={`w-1.5 h-1.5 rounded-full ${STATUS_META[id].dot}`} />}
              {label}
              <span className="tabular-nums opacity-70">{counts[id]}</span>
            </button>
          ))}
        </div>
        <SearchInput value={query} onChange={setQuery} placeholder="N° de commande, client, ville…" />
      </div>

      <div className="m2-panel overflow-hidden">
        {orders.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title={filter !== "ALL" || query ? "Aucune commande ne correspond" : "Aucune commande pour le moment"}
            hint={filter !== "ALL" || query ? "Changez le filtre ou la recherche." : "Envoyez un webhook de test pour voir une commande arriver en direct."}
            action={
              filter === "ALL" && !query ? (
                <button onClick={onTest} className="m2-btn-primary">
                  <FlaskConical className="w-4 h-4" />
                  Tester un webhook
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto m2-scroll">
            <table className="w-full text-sm">
              <thead className="border-b border-white/[0.06] bg-white/[0.02]">
                <tr>
                  <th className="m2-th text-left">Commande</th>
                  <th className="m2-th text-left">Statut</th>
                  <th className="m2-th text-left">Client</th>
                  <th className="m2-th text-right">Total</th>
                  <th className="m2-th text-left">Reçue</th>
                  <th className="m2-th" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    data-anim
                    tabIndex={0}
                    onClick={() => onOpen(order.id)}
                    onKeyDown={(e) => e.key === "Enter" && onOpen(order.id)}
                    className="m2-row cursor-pointer group focus:outline-none focus-visible:bg-white/[0.05]"
                  >
                    <td className="px-4 py-3.5 font-mono text-xs text-zinc-100">{order.externalOrderId}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={order.status} />
                      {order.failureReason && (
                        <div className="text-[11px] text-zinc-500 mt-1.5 max-w-xs truncate" title={order.failureReason}>
                          {order.failureReason}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-zinc-300">
                      {order.normalized ? (
                        <>
                          <div className="text-zinc-100">{order.normalized.customerName ?? "—"}</div>
                          <div className="text-[11px] text-zinc-500">{order.normalized.shippingCity ?? ""}</div>
                        </>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-zinc-100 font-medium">
                      {order.normalized ? money(order.normalized.totalAmount, order.normalized.currency) : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-zinc-500 text-xs whitespace-nowrap" title={dateTime(order.receivedAt)}>
                      {timeAgo(order.receivedAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <ArrowRight className="w-4 h-4 text-zinc-600 group-hover:text-brand-400 group-hover:translate-x-0.5 transition inline" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function OrderDrawer({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const [detail, setDetail] = useState<ReceivedOrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEscape(onClose);

  useEffect(() => {
    m2<ReceivedOrderDetail>(`integrations/orders/${orderId}`)
      .then(setDetail)
      .catch((e) => setError(e instanceof M2Error ? e.message : "Erreur inattendue"));
  }, [orderId]);

  const order = detail?.order;
  const n = order?.normalized;
  const panel = useIntro<HTMLElement>({ x: 80, opacity: 0, duration: 0.45 });

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <aside
        ref={panel}
        role="dialog"
        aria-modal="true"
        className="w-full max-w-xl h-full bg-zinc-950/95 backdrop-blur-xl border-l border-white/10 overflow-y-auto m2-scroll shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-6 py-5 border-b border-white/[0.07] sticky top-0 bg-zinc-950/90 backdrop-blur-xl z-10">
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">Commande</div>
            <h2 className="font-semibold text-white font-mono mt-0.5">{order?.externalOrderId ?? "…"}</h2>
            {order && (
              <div className="mt-2">
                <StatusBadge status={order.status} />
              </div>
            )}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5" aria-label="Fermer (Échap)">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-7">
          {error && <ErrorBanner message={error} />}
          {!detail && !error && <Spinner />}
          {order && (
            <>
              {order.failureReason && (
                <div className="p-4 rounded-2xl bg-rose-500/[0.07] border border-rose-500/25 text-rose-200 text-sm">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-rose-400 mb-1">Motif</div>
                  {order.failureReason}
                </div>
              )}

              <dl className="grid grid-cols-2 gap-px rounded-2xl overflow-hidden border border-white/[0.07] bg-white/[0.07]">
                <Info label="Reçue le" value={dateTime(order.receivedAt)} />
                <Info label="Traitée le" value={dateTime(order.processedAt)} />
                <Info label="Tentatives d'import" value={String(order.attempts)} />
                <Info label="Identifiant M2" value={order.id.slice(0, 8) + "…"} mono />
              </dl>

              {n ? (
                <>
                  <section>
                    <h3 className="m2-label !mb-3">Commande normalisée (envoyée à M3)</h3>
                    <dl className="grid grid-cols-2 gap-px rounded-2xl overflow-hidden border border-white/[0.07] bg-white/[0.07]">
                      <Info label="Client" value={n.customerName ?? "—"} />
                      <Info label="Téléphone" value={n.customerPhone ?? "—"} mono />
                      <Info label="E-mail" value={n.customerEmail ?? "—"} />
                      <Info label="Ville" value={n.shippingCity ?? "—"} />
                      <div className="col-span-2">
                        <Info label="Adresse" value={n.shippingAddress ?? "—"} />
                      </div>
                      <Info label="Total" value={money(n.totalAmount, n.currency)} strong />
                      <Info label="Paiement" value={n.cashOnDelivery ? "À la livraison (COD)" : "Déjà payée"} />
                    </dl>
                  </section>

                  <section>
                    <h3 className="m2-label !mb-3">Articles vérifiés auprès de M1</h3>
                    <div className="rounded-2xl border border-white/[0.07] overflow-hidden">
                      <table className="w-full text-sm">
                        <thead className="bg-white/[0.03]">
                          <tr>
                            <th className="m2-th !py-2.5 text-left">SKU</th>
                            <th className="m2-th !py-2.5 text-right">Qté</th>
                            <th className="m2-th !py-2.5 text-right">Prix</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {n.lines.map((line) => (
                            <tr key={line.sku}>
                              <td className="px-4 py-2.5">
                                <div className="font-mono text-xs text-zinc-100">{line.sku}</div>
                                <div className="text-[11px] text-zinc-500">{line.title}</div>
                              </td>
                              <td className="px-4 py-2.5 text-right tabular-nums text-zinc-300">{line.quantity}</td>
                              <td className="px-4 py-2.5 text-right tabular-nums text-zinc-100">{money(line.unitPrice, n.currency)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              ) : (
                <p className="text-sm text-zinc-500">Pas de commande normalisée : l&apos;import n&apos;a pas abouti.</p>
              )}

              <section>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="m2-label !mb-0">Payload brut reçu (JSONB)</h3>
                  <CopyButton value={JSON.stringify(detail.rawPayload, null, 2)} />
                </div>
                <pre className="p-4 rounded-2xl bg-black/50 border border-white/[0.07] text-xs text-zinc-300 font-mono overflow-x-auto max-h-96 m2-scroll leading-relaxed">
                  {JSON.stringify(detail.rawPayload, null, 2)}
                </pre>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

function Info({ label, value, mono = false, strong = false }: { label: string; value: string; mono?: boolean; strong?: boolean }) {
  return (
    <div className="bg-zinc-950 px-4 py-3 h-full">
      <dt className="text-[11px] text-zinc-500">{label}</dt>
      <dd className={`mt-0.5 break-words ${mono ? "font-mono text-xs text-zinc-200" : "text-sm text-zinc-100"} ${strong ? "font-semibold text-orange-200" : ""}`}>
        {value}
      </dd>
    </div>
  );
}

function WebhookTester({ shop, onSent, onOpenOrders }: { shop: Shop; onSent: () => void; onOpenOrders: () => void }) {
  const [preset, setPreset] = useState(SAMPLE_PRESETS[0].id);
  const [body, setBody] = useState(() => buildSample(shop.platform, SAMPLE_PRESETS[0].lines));
  const [secret, setSecret] = useState("");
  const [badSignature, setBadSignature] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<WebhookResponse | null>(null);

  useEffect(() => setSecret(recallSecret(shop.id)), [shop.id]);

  const jsonError = useMemo(() => {
    try {
      JSON.parse(body);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "JSON invalide";
    }
  }, [body]);

  function choose(id: string) {
    setPreset(id);
    setBody(buildSample(shop.platform, SAMPLE_PRESETS.find((p) => p.id === id)!.lines));
    setResult(null);
  }

  async function send() {
    setBusy(true);
    setResult(null);
    try {
      const signature = badSignature ? await signBase64(body, "mauvais-secret") : await signBase64(body, secret);
      setResult(await sendWebhook(shop.id, body, shop.signatureHeader, signature));
      onSent();
    } catch (e) {
      setResult({ status: 0, body: { detail: e instanceof Error ? e.message : "Erreur inattendue" } });
    } finally {
      setBusy(false);
    }
  }

  const ok = result !== null && (result.status === 202 || result.status === 200);
  const tone = result === null ? "" : ok ? "emerald" : result.status === 0 ? "rose" : "amber";

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <section className="m2-panel p-6 space-y-5">
        <div>
          <h2 className="font-semibold text-white">Simuler un webhook {shop.platform === "SHOPIFY" ? "Shopify" : "WooCommerce"}</h2>
          <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
            Le navigateur signe le corps en HMAC-SHA256 avec le secret de la boutique, puis l&apos;envoie à la Gateway exactement comme le ferait la plateforme.
          </p>
        </div>

        <div>
          <span className="m2-label">Scénario</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SAMPLE_PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => choose(p.id)}
                aria-pressed={preset === p.id}
                className={`text-left p-3.5 rounded-2xl border transition ${
                  preset === p.id ? "bg-brand-500/10 border-brand-500/50 ring-4 ring-brand-500/10" : "bg-black/30 border-white/10 hover:border-white/20"
                }`}
              >
                <div className="text-sm font-medium text-white">{p.label}</div>
                <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">{p.hint}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="secret" className="m2-label">
            Secret de la boutique
          </label>
          <input
            id="secret"
            type="password"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="whsec_…"
            autoComplete="off"
            className="m2-input font-mono"
          />
        </div>

        <label
          className={`flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer transition ${
            badSignature ? "bg-rose-500/[0.07] border-rose-500/30" : "bg-black/20 border-white/[0.07] hover:border-white/15"
          }`}
        >
          <input type="checkbox" checked={badSignature} onChange={(e) => setBadSignature(e.target.checked)} className="accent-rose-500 w-4 h-4" />
          <ShieldX className={`w-4 h-4 ${badSignature ? "text-rose-400" : "text-zinc-500"}`} />
          <span className="text-sm text-zinc-300">
            Envoyer avec une <strong className="text-rose-300 font-semibold">mauvaise signature</strong>
            <span className="block text-[11px] text-zinc-500">M2 doit répondre 401 et journaliser le refus.</span>
          </span>
        </label>

        <button onClick={send} disabled={busy || !!jsonError || (!secret && !badSignature)} className="m2-btn-primary w-full !py-3">
          {busy ? (
            <>
              <span className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              Envoi…
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              Envoyer le webhook
            </>
          )}
        </button>
        {!secret && !badSignature && <p className="text-[11px] text-zinc-500 -mt-2 text-center">Saisissez le secret pour signer la requête.</p>}

        {result && (
          <div
            className={`rounded-2xl border overflow-hidden ${
              tone === "emerald" ? "border-emerald-500/30" : tone === "rose" ? "border-rose-500/30" : "border-amber-500/30"
            }`}
          >
            <div
              className={`flex items-center justify-between px-4 py-2.5 ${
                tone === "emerald" ? "bg-emerald-500/10" : tone === "rose" ? "bg-rose-500/10" : "bg-amber-500/10"
              }`}
            >
              <span className="text-xs text-zinc-300">Réponse de la Gateway</span>
              <span
                className={`font-mono text-sm font-bold ${tone === "emerald" ? "text-emerald-300" : tone === "rose" ? "text-rose-300" : "text-amber-300"}`}
              >
                HTTP {result.status || "erreur"}
              </span>
            </div>
            <pre className="p-4 text-xs text-zinc-300 font-mono overflow-x-auto bg-black/40 m2-scroll">{JSON.stringify(result.body, null, 2)}</pre>
            {ok && (
              <button
                onClick={onOpenOrders}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-brand-300 hover:text-orange-200 border-t border-white/[0.06] bg-black/30"
              >
                Voir la commande dans l&apos;onglet Commandes
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </section>

      <section className="m2-panel p-6 space-y-3 flex flex-col">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-white">Corps de la requête</h2>
          <button onClick={() => choose(preset)} className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white">
            <RefreshCw className="w-3.5 h-3.5" />
            Nouvel identifiant
          </button>
        </div>
        <div className="relative flex-1">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            spellCheck={false}
            aria-invalid={!!jsonError}
            className={`w-full h-full min-h-[28rem] p-4 rounded-2xl bg-black/50 border text-xs text-zinc-200 font-mono leading-relaxed focus:outline-none focus:ring-4 resize-y m2-scroll ${
              jsonError ? "border-rose-500/50 focus:ring-rose-500/10" : "border-white/[0.08] focus:border-brand-500/60 focus:ring-brand-500/10"
            }`}
          />
          <span
            className={`absolute top-3 right-3 px-2 py-0.5 rounded-md text-[10px] font-semibold ring-1 ring-inset ${
              jsonError ? "bg-rose-500/10 text-rose-300 ring-rose-500/30" : "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
            }`}
          >
            {jsonError ? "JSON invalide" : "JSON valide"}
          </span>
        </div>
        <p className="text-[11px] text-zinc-500">
          Renvoyer le même identifiant de commande donne un 200 « doublon » : M2 ne crée jamais deux fois la même commande.
        </p>
      </section>
    </div>
  );
}
