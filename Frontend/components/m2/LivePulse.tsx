"use client";

import { useEffect, useState } from "react";

type Health = "checking" | "up" | "down";

/** Indique si la Gateway et M2 répondent (vérification toutes les 10 s). */
export default function LivePulse() {
  const [health, setHealth] = useState<Health>("checking");

  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const res = await fetch("/api/m2/integrations/shops", { cache: "no-store" });
        if (alive) setHealth(res.ok ? "up" : "down");
      } catch {
        if (alive) setHealth("down");
      }
    };
    check();
    const timer = setInterval(check, 10000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const meta = {
    checking: { dot: "bg-zinc-500", text: "Vérification…", cls: "text-zinc-400" },
    up: { dot: "bg-emerald-400", text: "M2 en ligne", cls: "text-emerald-300" },
    down: { dot: "bg-rose-500", text: "M2 injoignable", cls: "text-rose-300" },
  }[health];

  return (
    <span
      className={`hidden md:inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/[0.04] border border-white/[0.07] ${meta.cls}`}
      title="État de la Gateway et du service M2"
    >
      <span className="relative flex w-2 h-2">
        {health === "up" && <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-60" />}
        <span className={`relative w-2 h-2 rounded-full ${meta.dot}`} />
      </span>
      {meta.text}
    </span>
  );
}
