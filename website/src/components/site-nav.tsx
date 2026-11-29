"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { TrackedLink } from "@/components/tracked-link";

const links = [
  ["How it works", "/#how-it-works"],
  ["Features", "/#pillars"],
  ["For families", "/#families"],
  ["Download", "/download"],
  ["Support", "/support"],
  ["FAQ", "/faq"],
] as const;

export function SiteNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const waitlistHref = pathname === "/" || pathname === "/waitlist" ? "#join" : "/waitlist";

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !navRef.current?.contains(event.target)) {
        setOpen(false);
      }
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

  const waitlistLink = (className: string) => (
    <TrackedLink
      className={`nav-waitlist ${className}`}
      href={waitlistHref}
      event="homepage_cta_clicked"
      properties={{ destination: "waitlist", placement: "navigation" }}
      onClick={() => setOpen(false)}
    >
      Join waitlist <ArrowRight aria-hidden="true" />
    </TrackedLink>
  );

  return (
    <header className="site-header">
      <nav
        className="nav-wrap"
        aria-label="Main navigation"
        ref={navRef}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        <div className="nav-brand">
          <Wordmark onClick={() => setOpen(false)} />
        </div>
        {waitlistLink("nav-waitlist-compact")}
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
          {links.map(([label, href], index) => (
            <Link key={href} className={index >= 4 ? "nav-support-link" : undefined} href={href} onClick={() => setOpen(false)} aria-current={pathname === href ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </div>
        {waitlistLink("nav-waitlist-wide")}
      </nav>
    </header>
  );
}
