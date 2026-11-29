"use client";

import { useEffect } from "react";

// The longest sequence in home-motion.css settles in 1.85 seconds.
const entranceWindowMs = 2000;

export function HomeMotion() {
  useEffect(() => {
    const homepage = document.querySelector(".bloom-home");
    if (!homepage) return;

    const header = document.querySelector(".site-header");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const entered = new WeakSet<Element>();
    const pendingEntrances = new Map<Element, number>();
    const sunrise = CSS.supports("animation-timeline: view()")
      ? null
      : homepage.querySelector<HTMLElement>(".home-cta");
    let observer: IntersectionObserver | undefined;
    let sunriseObserver: IntersectionObserver | undefined;
    let sunriseVisible = false;
    let frame = 0;

    function clearEntrances() {
      for (const [element, timeout] of pendingEntrances) {
        window.clearTimeout(timeout);
        element.removeAttribute("data-bloom-entered");
      }
      pendingEntrances.clear();
    }

    function observeEntrances() {
      observer?.disconnect();
      if (reducedMotion.matches) {
        clearEntrances();
        clearParallax();
        return;
      }
      if (!("IntersectionObserver" in window)) return;

      observer = new IntersectionObserver((entries, currentObserver) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          entered.add(target);
          target.setAttribute("data-bloom-entered", "");
          pendingEntrances.set(target, window.setTimeout(() => {
            target.removeAttribute("data-bloom-entered");
            pendingEntrances.delete(target);
          }, entranceWindowMs));
          currentObserver.unobserve(target);
        }
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.12 });

      homepage?.querySelectorAll("[data-bloom-reveal]").forEach((element) => {
        if (!entered.has(element)) observer?.observe(element);
      });
      updateScrollEffects();
    }

    function clearParallax() {
      cancelAnimationFrame(frame);
      frame = 0;
      sunrise?.style.removeProperty("--bloom-sunrise-shift");
      sunrise?.style.removeProperty("--bloom-sunrise-scale");
    }

    function updateScrollEffects() {
      header?.toggleAttribute("data-bloom-scrolled", window.scrollY > 8);
      if (!sunrise || !sunriseVisible || reducedMotion.matches || frame) return;

      frame = requestAnimationFrame(() => {
        frame = 0;
        const { top, height } = sunrise.getBoundingClientRect();
        const progress = Math.max(0, Math.min(1, (window.innerHeight - top) / (window.innerHeight + height)));
        // Match the native timeline's overscan and 24px total travel.
        const strength = 1 - Math.abs((progress % .5) - .25) * 4;
        const direction = progress < .5 ? 1 : -1;
        sunrise.style.setProperty("--bloom-sunrise-shift", `${direction * 12 * strength}px`);
        sunrise.style.setProperty("--bloom-sunrise-scale", String(1 + .105 * strength));
      });
    }

    if (sunrise && "IntersectionObserver" in window) {
      sunriseObserver = new IntersectionObserver(([entry]) => {
        sunriseVisible = entry.isIntersecting;
        if (sunriseVisible) updateScrollEffects();
        else clearParallax();
      });
      sunriseObserver.observe(sunrise);
    }

    observeEntrances();
    updateScrollEffects();
    reducedMotion.addEventListener("change", observeEntrances);
    window.addEventListener("scroll", updateScrollEffects, { passive: true });
    if (sunrise) window.addEventListener("resize", updateScrollEffects);

    return () => {
      observer?.disconnect();
      sunriseObserver?.disconnect();
      clearEntrances();
      clearParallax();
      reducedMotion.removeEventListener("change", observeEntrances);
      window.removeEventListener("scroll", updateScrollEffects);
      window.removeEventListener("resize", updateScrollEffects);
      header?.removeAttribute("data-bloom-scrolled");
    };
  }, []);

  return null;
}
