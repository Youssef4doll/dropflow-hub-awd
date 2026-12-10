"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";

/* Courbes maison (style Osmo) : enregistrées une fois côté navigateur. */
let registered = false;
function setup() {
  if (registered || typeof window === "undefined") return;
  gsap.registerPlugin(CustomEase);
  CustomEase.create("osmo", "M0,0 C0.625,0.05 0,1 1,1");
  CustomEase.create("energy", "M0,0 C0.32,0.72 0,1 1,1");
  gsap.defaults({ ease: "osmo", duration: 0.8 });
  registered = true;
}

/** Respecte « réduire les animations » du système : l'état change, mais instantanément. */
export const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Entrée en cascade des éléments marqués [data-reveal]. Seuls les nouveaux éléments sont animés :
 * l'écran se rafraîchit toutes les 3-5 s, les lignes déjà affichées ne rejouent pas l'animation.
 */
export function useEnter<T extends HTMLElement = HTMLDivElement>() {
  const root = useRef<T>(null);
  useLayoutEffect(() => {
    setup();
    if (!root.current) return;
    const fresh = root.current.querySelectorAll<HTMLElement>("[data-reveal]:not([data-revealed])");
    if (fresh.length === 0) return;
    fresh.forEach((el) => el.setAttribute("data-revealed", ""));
    if (reduced()) return;
    gsap.fromTo(fresh, { autoAlpha: 0, y: "1.5em" }, { autoAlpha: 1, y: 0, duration: 1, stagger: 0.04, clearProps: "opacity,visibility,transform" });
  });
  return root;
}

/** Apparition d'un seul élément (fenêtre, tiroir) à son montage. */
export function useIntro<T extends HTMLElement = HTMLDivElement>(from: gsap.TweenVars) {
  const el = useRef<T>(null);
  useLayoutEffect(() => {
    setup();
    if (!el.current || reduced()) return;
    const tween = gsap.from(el.current, { duration: 0.7, ease: "osmo", clearProps: "opacity,transform", ...from });
    return () => {
      tween.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return el;
}

/** Titre révélé mot par mot depuis un masque (yPercent 110 → 0). */
export function SplitHeading({
  text,
  as: Tag = "h1",
  className = "",
  delay = 0,
}: {
  text: string;
  as?: "h1" | "h2" | "h3";
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    setup();
    const words = ref.current?.querySelectorAll<HTMLElement>("[data-split-word]");
    if (!words?.length || reduced()) return;
    const tween = gsap.fromTo(words, { yPercent: 110 }, { yPercent: 0, duration: 1.1, stagger: 0.035, delay, clearProps: "transform" });
    return () => {
      tween.kill();
    };
  }, [text, delay]);
  const words = text.split(" ");
  return (
    <Tag ref={ref} className={className} aria-label={text}>
      {words.map((word, i) => (
        <span key={i} aria-hidden className="df-split__mask">
          <span data-split-word className="df-split__word">
            {word}
            {i < words.length - 1 ? " " : ""}
          </span>
        </span>
      ))}
    </Tag>
  );
}

/**
 * Pastille qui glisse entre les éléments d'une barre segmentée. Sous React, on ne déplace pas
 * l'indicateur dans le DOM (React en garde la propriété) : on mesure la cible et on anime position et taille.
 * Suit le survol et le focus clavier, puis revient sur l'élément actif ([data-flip-active]).
 */
export function useFlipPill<T extends HTMLElement = HTMLDivElement>(deps: unknown[] = []) {
  const wrap = useRef<T>(null);
  useEffect(() => {
    setup();
    const root = wrap.current;
    if (!root) return;
    const bg = root.querySelector<HTMLElement>("[data-flip-bg]");
    const items = Array.from(root.querySelectorAll<HTMLElement>("[data-flip-item]"));
    if (!bg || items.length === 0) return;
    const duration = reduced() ? 0 : 0.45;
    let current: HTMLElement | null = null;

    const moveTo = (target: HTMLElement | null, instant = false) => {
      if (!target) {
        gsap.to(bg, { autoAlpha: 0, duration: 0.2 });
        current = null;
        return;
      }
      if (target === current && !instant) return;
      const first = current === null;
      current = target;
      gsap.to(bg, {
        x: target.offsetLeft,
        y: target.offsetTop,
        width: target.offsetWidth,
        height: target.offsetHeight,
        autoAlpha: 1,
        duration: instant || first ? 0 : duration,
        ease: "osmo",
      });
    };
    const active = () => root.querySelector<HTMLElement>("[data-flip-active]");
    moveTo(active(), true);

    const onResize = () => moveTo(active(), true);
    window.addEventListener("resize", onResize);
    if (document.fonts) document.fonts.ready.then(onResize);

    const handlers = items.map((item) => {
      const enter = () => moveTo(item);
      const leave = () => moveTo(active());
      item.addEventListener("mouseenter", enter);
      item.addEventListener("focus", enter);
      item.addEventListener("mouseleave", leave);
      item.addEventListener("blur", leave);
      return { item, enter, leave };
    });
    return () => {
      window.removeEventListener("resize", onResize);
      gsap.killTweensOf(bg);
      handlers.forEach(({ item, enter, leave }) => {
        item.removeEventListener("mouseenter", enter);
        item.removeEventListener("focus", enter);
        item.removeEventListener("mouseleave", leave);
        item.removeEventListener("blur", leave);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return wrap;
}

/** Compteur animé : glisse de l'ancienne valeur vers la nouvelle quand les commandes arrivent. */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  const shown = useRef({ n: 0 });
  useEffect(() => {
    setup();
    const node = el.current;
    if (!node) return;
    if (reduced()) {
      node.textContent = String(value);
      shown.current.n = value;
      return;
    }
    const changed = value !== shown.current.n;
    const tween = gsap.to(shown.current, {
      n: value,
      duration: 1.2,
      ease: "osmo",
      onUpdate: () => {
        node.textContent = String(Math.round(shown.current.n));
      },
    });
    if (changed) gsap.fromTo(node, { yPercent: 30, autoAlpha: 0.4 }, { yPercent: 0, autoAlpha: 1, duration: 0.8, clearProps: "transform,opacity,visibility" });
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

/** Libellé de bouton qui roule au survol (deux libellés empilés, transition CSS). */
export function RollLabel({ children }: { children: string }) {
  return (
    <span className="df-btn__roll">
      <span className="df-btn__label">{children}</span>
      <span className="df-btn__label" aria-hidden>
        {children}
      </span>
    </span>
  );
}

/**
 * Chargement d'entrée : lettres qui montent, barre et compteur 0 → 100, puis le rideau se lève.
 * Joué une fois par session d'onglet (sessionStorage), jamais avec « réduire les animations ».
 */
export function IntroLoader({ word = "DropFlow" }: { word?: string }) {
  const [show, setShow] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced() || sessionStorage.getItem("df:intro") === "1") return;
    sessionStorage.setItem("df:intro", "1");
    setShow(true);
  }, []);

  useLayoutEffect(() => {
    if (!show || !root.current) return;
    setup();
    const el = root.current;
    const letters = el.querySelectorAll("[data-loader-letter]");
    const fill = el.querySelector("[data-loader-fill]");
    const count = el.querySelector<HTMLElement>("[data-loader-count]");
    const counter = { n: 0 };
    const tl = gsap.timeline({ defaults: { ease: "expo.inOut" }, onComplete: () => setShow(false) });
    tl.fromTo(letters, { yPercent: 110 }, { yPercent: 0, stagger: 0.035, duration: 1.1 })
      .fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: 1.3 }, 0.2)
      .to(counter, { n: 100, duration: 1.3, onUpdate: () => void (count && (count.textContent = String(Math.round(counter.n)).padStart(3, "0"))) }, 0.2)
      .to(letters, { yPercent: -110, stagger: 0.02, duration: 0.8 }, ">-0.1")
      .to(el, { yPercent: -100, duration: 1 }, "<0.2");
    return () => {
      tl.kill();
    };
  }, [show]);

  if (!show) return null;
  return (
    <div ref={root} className="df-loader" aria-hidden>
      <div className="flex justify-between items-center">
        <span className="df-eyebrow is--lime">M2 · Integration Service</span>
        <span className="df-loader__count">
          <span data-loader-count>000</span>%
        </span>
      </div>
      <div className="flex flex-col gap-[1.5em]">
        <div className="df-loader__title">
          {word.split("").map((c, i) => (
            <span key={i} data-loader-letter className="df-loader__letter">
              {c}
            </span>
          ))}
        </div>
        <div className="df-loader__bar">
          <div data-loader-fill className="df-loader__fill" />
        </div>
      </div>
    </div>
  );
}
