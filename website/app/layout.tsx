import type { Metadata, Viewport } from "next";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";
import "./campaign.css";
import "./home-motion.css";
import { allowIndexing, site, publishedCanonical } from "@/lib/site";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { CookieConsent } from "@/components/cookie-consent";

export const metadata: Metadata = {
  metadataBase: site.origin ? new URL(site.origin) : undefined,
  title: { default: "Bloom — Reclaim your time. Build something better.", template: "%s — Bloom" },
  description: site.description,
  applicationName: "Bloom",
  alternates: { canonical: publishedCanonical("/") },
  openGraph: { title: "Bloom — Reclaim your time. Build something better.", description: site.description, siteName: "Bloom", type: "website", url: publishedCanonical("/"), images: publishedCanonical("/og") ? [{ url: publishedCanonical("/og")!, width: 1200, height: 630, alt: "Reclaim your time and build something better with Bloom" }] : undefined },
  twitter: { card: "summary_large_image", title: "Bloom — Reclaim your time. Build something better.", description: site.description, images: publishedCanonical("/og") ? [publishedCanonical("/og")!] : undefined },
  robots: allowIndexing ? { index: true, follow: true } : { index: false, follow: false },
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } } : {}),
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F7F9FF" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const jsonLd = { "@context": "https://schema.org", "@type": "Organization", name: "Bloom", description: site.description, url: site.origin || undefined };
  return <html lang="en" data-scroll-behavior="smooth"><body><a className="skip-link" href="#main-content">Skip to content</a><SiteNav /><main id="main-content">{children}</main><SiteFooter /><CookieConsent /><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} /></body></html>;
}
