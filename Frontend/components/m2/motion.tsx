"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import gsap from "gsap";

/** Respecte « réduire les animations » du système. */
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Entrée en cascade (GSAP) des éléments marqués data-anim. Seuls les nouveaux éléments sont animés :
 * l'écran se rafraîchit toutes les 3-5 s, les lignes déjà affichées ne rejouent pas l'animation.
 */
export function useEnter<T extends HTMLElement = HTMLDivElement>() {
  const root = useRef<T>(null);
  useLayoutEffect(() => {
    if (!root.current) return;
    const fresh = root.current.querySelectorAll<HTMLElement>("[data-anim]:not([data-animated])");
    if (fresh.length === 0) return;
    fresh.forEach((el) => el.setAttribute("data-animated", "1"));
    if (reduced()) return;
    gsap.from(fresh, { opacity: 0, y: 18, duration: 0.55, ease: "power3.out", stagger: 0.07, clearProps: "opacity,transform" });
  });
  return root;
}

/** Animation d'apparition d'un seul élément (fenêtre, tiroir) à son montage. */
export function useIntro<T extends HTMLElement = HTMLDivElement>(from: gsap.TweenVars) {
  const el = useRef<T>(null);
  useLayoutEffect(() => {
    if (!el.current || reduced()) return;
    const tween = gsap.from(el.current, { duration: 0.4, ease: "power3.out", clearProps: "opacity,transform", ...from });
    return () => {
      tween.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return el;
}

/** Compteur animé : glisse de l'ancienne valeur vers la nouvelle quand les commandes arrivent. */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  const shown = useRef({ n: 0 });
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    if (reduced()) {
      node.textContent = String(value);
      shown.current.n = value;
      return;
    }
    const tween = gsap.to(shown.current, {
      n: value,
      duration: 0.8,
      ease: "power2.out",
      onUpdate: () => {
        node.textContent = String(Math.round(shown.current.n));
      },
    });
    if (value !== shown.current.n) {
      gsap.fromTo(node, { scale: 1.25, color: "#fb923c" }, { scale: 1, color: "#ffffff", duration: 0.6, ease: "back.out(2)", clearProps: "transform,color" });
    }
    return () => {
      tween.kill();
    };
  }, [value]);
  return (
    <span ref={el} className={className}>
      0
    </span>
  );
}
