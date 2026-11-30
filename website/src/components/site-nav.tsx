"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { TrackedLink } from "@/components/tracked-link";

const links = [
  ["Home", "/"],
  ["How it works", "/how-it-works"],
  ["Features", "/features"],
  ["Downloads", "/downloads"],
  ["Support", "/support"],
  ["FAQ", "/faq"],
] as const;

export function SiteNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const howItWorks = pathname === "/how-it-works";
  const downloads = pathname === "/downloads";
  const features = pathname === "/features";
  const waitlist = pathname === "/waitlist";
  const includeWaitlist = howItWorks || downloads || features || waitlist;
  const navLinks = waitlist
    ? links.slice(0, 4)
    : includeWaitlist
      ? [...links.slice(0, 4), ["Waitlist", "/waitlist#join"] as const, ...links.slice(4)]
      : links;
  const navRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !navRef.current?.contains(event.target)) setOpen(false);
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  return (
    <header className={`site-header${waitlist ? " site-header-waitlist" : ""}`}>
      <nav
        className="nav-wrap"
        aria-label="Main navigation"
        ref={navRef}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        <div className="nav-brand"><Wordmark onClick={() => setOpen(false)} /></div>
        <TrackedLink
          className="nav-action nav-action-primary nav-mobile-download"
          href={waitlist ? "#join" : "/downloads#launch-updates"}
          event="homepage_cta_clicked"
          properties={{ destination: waitlist ? "waitlist" : "download", placement: "navigation" }}
          onClick={() => setOpen(false)}
        >
          {waitlist ? "Join Waitlist" : <>Get Bloom <ArrowRight aria-hidden="true" /></>}
        </TrackedLink>
        <button
          className="nav-toggle"
          type="button"
          ref={toggleRef}
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          aria-controls="site-navigation-links"
          onClick={() => setOpen(!open)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <div id="site-navigation-links" className={`nav-links${open ? " nav-links-open" : ""}`}>
          {navLinks.map(([label, href]) => (
            <Link
              key={href}
              className={href === "/support" || href === "/faq" ? "nav-support-link" : undefined}
              href={href}
              onClick={() => setOpen(false)}
              aria-current={pathname === href || (href === "/downloads" && pathname === "/download") ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
          {!includeWaitlist && <TrackedLink
            className="nav-mobile-updates"
            href="/waitlist#join"
            event="homepage_cta_clicked"
            properties={{ destination: "waitlist", placement: "navigation" }}
            onClick={() => setOpen(false)}
          >
            Get launch updates <ArrowRight aria-hidden="true" />
          </TrackedLink>}
        </div>
        <div className="nav-actions">
          {!includeWaitlist && <TrackedLink
            className="nav-action nav-action-secondary"
            href="/waitlist#join"
            event="homepage_cta_clicked"
            properties={{ destination: "waitlist", placement: "navigation" }}
          >
            Get updates
          </TrackedLink>}
          <TrackedLink
            className="nav-action nav-action-primary"
            href={waitlist ? "#join" : "/downloads#launch-updates"}
            event="homepage_cta_clicked"
            properties={{ destination: waitlist ? "waitlist" : "download", placement: "navigation" }}
          >
            {waitlist ? "Join Waitlist" : <>Get Bloom <ArrowRight aria-hidden="true" /></>}
          </TrackedLink>
        </div>
      </nav>
    </header>
  );
}
