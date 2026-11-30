"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Slide = {
  id: string;
  title: string;
  content: ReactNode;
};

const rotationMs = 4200;

export function PillarCarousel({ slides }: { slides: readonly Slide[] }) {
  const carousel = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [position, setPosition] = useState({ index: 0, direction: 0 });
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [finePointer, setFinePointer] = useState(true);
  const [announcement, setAnnouncement] = useState("");
  const rotating = visible && finePointer && !reducedMotion && !hovered && !focused;

  useEffect(() => {
    const element = carousel.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointerPreference = window.matchMedia("(hover: hover) and (pointer: fine)");
    let inView = false;

    function syncVisibility() {
      setVisible(inView && !document.hidden);
    }

    function syncPreference() {
      setReducedMotion(preference.matches);
    }

    function syncPointerPreference() {
      setFinePointer(pointerPreference.matches);
    }

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.2;
      syncVisibility();
    }, { threshold: 0.2 });

    observer.observe(element);
    syncPreference();
    syncPointerPreference();
    preference.addEventListener("change", syncPreference);
    pointerPreference.addEventListener("change", syncPointerPreference);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      observer.disconnect();
      preference.removeEventListener("change", syncPreference);
      pointerPreference.removeEventListener("change", syncPointerPreference);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timeout = window.setTimeout(() => {
      setPosition(({ index }) => ({ index: (index + 1) % slides.length, direction: 1 }));
      setAnnouncement("");
    }, rotationMs);
    return () => window.clearTimeout(timeout);
  }, [position.index, rotating, slides.length]);

  function move(direction: -1 | 1) {
    const index = (position.index + direction + slides.length) % slides.length;
    setPosition({ index, direction });
    setAnnouncement(`${slides[index].title}, ${index + 1} of ${slides.length}`);
  }

  function select(index: number) {
    if (index === position.index) return;
    setPosition({ index, direction: index > position.index ? 1 : -1 });
    setAnnouncement(`${slides[index].title}, ${index + 1} of ${slides.length}`);
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const controls = carousel.current?.querySelector<HTMLButtonElement>(event.key === "ArrowLeft" ? "[data-previous]" : "[data-next]");
    controls?.focus();
    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }

  return (
    <div
      className="home-pillar-carousel"
      data-rotating={rotating || undefined}
      style={{ "--pillar-rotation-time": `${rotationMs}ms` } as CSSProperties}
      ref={carousel}
      role="group"
      aria-roledescription="carousel"
      aria-label="Bloom dimensions"
      onKeyDown={handleKey}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
    >
      <div
        className="home-pillar-track"
        data-direction={position.direction === -1 ? "back" : "forward"}
        onTouchStart={(event) => {
          const point = event.touches[0];
          touch.current = { x: point.clientX, y: point.clientY };
        }}
        onTouchCancel={() => { touch.current = null; }}
        onTouchEnd={(event) => {
          const start = touch.current;
          touch.current = null;
          if (!start) return;
          const point = event.changedTouches[0];
          const dx = point.clientX - start.x;
          const dy = point.clientY - start.y;
          if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) move(dx < 0 ? 1 : -1);
        }}
      >
        {slides.map(({ id, title, content }, index) => {
          const offset = (index - position.index + slides.length) % slides.length;
          const slot = offset === 0 ? "center" : offset === 1 ? "right" : offset === slides.length - 1 ? "left" : "parked";
          const parked = slot === "parked";
          const arriving = (position.direction === 1 && slot === "right") || (position.direction === -1 && slot === "left");

          return (
            <div
              key={id}
              className="home-pillar-slide"
              data-position={slot}
              data-arriving={arriving || undefined}
              role="group"
              aria-roledescription="slide"
              aria-label={`${title}, ${index + 1} of ${slides.length}`}
              aria-hidden={parked || undefined}
              inert={parked}
            >
              {content}
              {slot === "center" && (
                <svg className="home-pillar-orbit" aria-hidden="true" focusable="false">
                  <rect className="home-pillar-orbit-outline" pathLength="100" />
                  <rect className="home-pillar-orbit-glow" pathLength="100" />
                  <rect className="home-pillar-orbit-light" pathLength="100" />
                </svg>
              )}
            </div>
          );
        })}
      </div>
      <div className="home-pillar-controls">
        <button type="button" data-previous="" onClick={() => move(-1)} aria-label="Previous dimension"><ChevronLeft aria-hidden="true" /></button>
        <div className="home-pillar-position" role="group" aria-label="Choose a dimension">
          {slides.map(({ id, title }, index) => (
            <button
              key={id}
              type="button"
              onClick={() => select(index)}
              aria-label={`Show ${title} dimension`}
              aria-pressed={index === position.index}
            >
              <span aria-hidden="true" />
            </button>
          ))}
        </div>
        <button type="button" data-next="" onClick={() => move(1)} aria-label="Next dimension"><ChevronRight aria-hidden="true" /></button>
      </div>
      <span className="home-pillar-announcement" aria-live="polite" aria-atomic="true">{announcement}</span>
    </div>
  );
}
