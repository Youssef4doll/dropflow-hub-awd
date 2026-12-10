"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ScrollText } from "lucide-react";
import { M2Error, m2, type IntegrationLog, type LogType } from "@/lib/m2";
import { useEnter } from "./motion";
import { EmptyState, ErrorBanner, LOG_META, LogBadge, PageHeader, SearchInput, Skeleton, dateTime, timeAgo } from "./ui";

type Group = "ALL" | "OK" | "ERR" | "WARN";
const GROUPS: { id: Group; label: string; types: LogType[] | null }[] = [
  { id: "ALL", label: "Tout", types: null },
  { id: "OK", label: "Succès", types: ["SHOP_CONNECTED", "WEBHOOK_RECEIVED", "ORDER_IMPORTED", "SYNC_REQUESTED"] },
  { id: "ERR", label: "Erreurs", types: ["SIGNATURE_REJECTED", "ORDER_REJECTED"] },
  { id: "WARN", label: "À surveiller", types: ["ORDER_QUARANTINED", "WEBHOOK_DUPLICATE"] },
];

/** Journal d'intégration de toutes les boutiques (100 dernières entrées). */
export default function GlobalLogs() {
  const [logs, setLogs] = useState<IntegrationLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState<Group>("ALL");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    try {
      setLogs(await m2<IntegrationLog[]>("integrations/logs"));
      setError(null);
    } catch (e) {
      setError(e instanceof M2Error ? e.message : "Erreur inattendue");
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [load]);

  const visible = useMemo(() => {
    const types = GROUPS.find((g) => g.id === group)!.types;
    const q = query.trim().toLowerCase();
    return (logs ?? []).filter((l) => (!types || types.includes(l.type)) && (!q || (l.message ?? "").toLowerCase().includes(q)));
  }, [logs, group, query]);

  const root = useEnter<HTMLDivElement>();

  return (
    <div ref={root} className="space-y-8">
      <PageHeader
        eyebrow="Traçabilité"
        title="Journal d'intégration"
        description="Tous les échanges avec les boutiques : webhooks reçus, signatures refusées, imports, quarantaines. Actualisé toutes les 3 secondes."
      />

      <div data-anim className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {GROUPS.map(({ id, label, types }) => {
            const n = (logs ?? []).filter((l) => !types || types.includes(l.type)).length;
            return (
              <button key={id} onClick={() => setGroup(id)} className={`m2-chip ${group === id ? "m2-chip-on" : "m2-chip-off"}`}>
                {label}
                <span className="tabular-nums opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <SearchInput value={query} onChange={setQuery} placeholder="Rechercher dans les messages…" />
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {!logs && !error && <Skeleton className="h-96" />}
      {logs && <Timeline logs={visible} showShop />}
    </div>
  );
}

/** Journal en frise chronologique (réutilisé dans la fiche boutique). */
export function Timeline({ logs, showShop = false }: { logs: IntegrationLog[]; showShop?: boolean }) {
  if (logs.length === 0) {
    return (
      <div className="m2-panel">
        <EmptyState icon={ScrollText} title="Journal vide" hint="Les événements apparaîtront ici dès qu'une boutique enverra un webhook." />
      </div>
    );
  }
  return (
    <div className="m2-panel p-2 sm:p-3">
      <ol className="relative">
        {logs.map((log, i) => (
          <li key={`${log.createdAt}-${i}`} data-anim className="group relative flex gap-4 px-3 py-3 rounded-xl hover:bg-white/[0.03] transition">
            <div className="relative flex flex-col items-center pt-1.5">
              <span className={`relative z-10 w-2.5 h-2.5 rounded-full ring-4 ring-[#0d0e13] ${LOG_META[log.type]?.dot ?? "bg-zinc-400"}`} />
              {i < logs.length - 1 && <span className="absolute top-4 -bottom-5 w-px bg-white/[0.07]" />}
            </div>
            <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
              <div className="sm:w-44 shrink-0">
                <LogBadge type={log.type} />
              </div>
              <p className="flex-1 min-w-0 text-sm text-zinc-300 break-words">{log.message}</p>
              <div className="flex items-center gap-3 shrink-0">
                <time className="text-[11px] text-zinc-500 tabular-nums whitespace-nowrap" title={dateTime(log.createdAt)}>
                  {timeAgo(log.createdAt)}
                </time>
                {showShop && log.shopId && (
                  <Link
                    href={`/integrations/shops/${log.shopId}`}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-300 hover:text-orange-200 whitespace-nowrap"
                  >
                    Boutique
                    <ArrowUpRight className="w-3 h-3" />
                  </Link>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
