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
    checking: { bg: "rgba(244,244,244,.08)", fg: "#b8b8b8", text: "Vérification" },
    up: { bg: "#a1ff62", fg: "#151313", text: "M2 en ligne" },
    down: { bg: "#f84131", fg: "#ffffff", text: "M2 injoignable" },
  }[health];

  return (
    <span
      className="hidden md:inline-flex items-center gap-[0.5em] h-[2.25em] px-[0.875em] rounded-[0.3125em] text-[0.875em]"
      style={{ background: meta.bg, color: meta.fg }}
      title="État de la Gateway et du service M2"
    >
      <span className={`w-[0.5em] h-[0.5em] rounded-full ${health === "up" ? "animate-pulse" : ""}`} style={{ background: "currentColor" }} />
      {meta.text}
    </span>
  );
}
