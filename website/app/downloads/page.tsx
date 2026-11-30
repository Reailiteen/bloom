import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Apple, ArrowRight, ArrowUpRight, Bell,
  ShieldCheck, Trash2, Users,
} from "lucide-react";
import "@fontsource-variable/fraunces/wght.css";
import "./downloads.css";
import { FAQList } from "@/components/faq-list";
import { DownloadsMotion } from "@/components/downloads-motion";
import { TrackedLink } from "@/components/tracked-link";
import { WaitlistForm } from "@/components/waitlist-form";
import { platforms, publishedCanonical } from "@/lib/site";

const imageRoot = "/images/bloom/downloads";
const platformOrder = ["ios", "android", "macos", "windows"] as const;
const platformPresentation = {
  ios: { name: "iOS", availability: "For iPhone" },
  android: { name: "Android", availability: "For Android devices" },
  macos: { name: "macOS", availability: "For Mac" },
  windows: { name: "Windows", availability: "For Windows PC" },
} as const;

const platformFaqAnswer = `Bloom's current platform status: ${platforms.map(({ name, label }) => `${name} — ${label.toLowerCase()}`).join("; ")}. There is no public release date. Join the launch list to hear when a version is ready.`;
const questions = [
  { id: "downloads-availability", q: "When will Bloom be available?", a: platformFaqAnswer },
  { id: "downloads-pricing", q: "Will Bloom be free?", a: "Bloom is planned as a paid app, but public pricing has not been announced. There is no general free tier or public free trial." },
  { id: "downloads-account", q: "Do I need to create an account?", a: "A Bloom account keeps your activities and shared credit balance connected across your devices. Personal Mode works without family supervision." },
  { id: "downloads-sync", q: "Will my data sync across devices?", a: "Your credit balance is shared through one server-authoritative account ledger. App selections and operating-system permissions remain specific to each device where required." },
  { id: "downloads-privacy", q: "How is my data kept private and secure?", a: "Bloom's public app privacy notice is still a draft, and account, provider, and retention details need confirmation. On this website, optional analytics stay off unless you consent." },
];

export const metadata: Metadata = {
  title: "Downloads",
  description: "Check Bloom availability for iPhone, Android, Mac, and Windows, and get launch updates for your devices.",
  alternates: { canonical: publishedCanonical("/downloads") },
  openGraph: {
    title: "Get Bloom on your devices",
    description: "See platform availability and get launch updates for Bloom.",
    url: publishedCanonical("/downloads"),
    type: "website",
  },
  twitter: {
    title: "Get Bloom on your devices",
    description: "See platform availability and get launch updates for Bloom.",
  },
};

function PlatformIcon({ platformId }: { platformId: (typeof platformOrder)[number] }) {
  if (platformId === "android") {
    return <Image src="/images/platforms/android.svg" alt="" width={48} height={48} />;
  }
  if (platformId === "ios") return <Apple aria-hidden="true" />;
  if (platformId === "macos") return <Apple aria-hidden="true" />;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M2 4.3 10.6 3v8.1H2zm10.1-1.5L22 1.3v9.8h-9.9zM2 12.6h8.6v8.1L2 19.4zm10.1 0H22v9.8l-9.9-1.5z" />
    </svg>
  );
}

export default function DownloadsPage() {
  return (
    <div className="downloads-page">
      <DownloadsMotion />

      <section className="downloads-hero" aria-labelledby="downloads-title" data-downloads-reveal="">
        <div className="downloads-hero-photo">
          <Image
            src={`${imageRoot}/hero-workspace.webp`}
            alt="A Bloom-branded laptop on a sunlit desk beside books, a plant, and a water bottle."
            fill
            sizes="100vw"
            preload
          />
        </div>
        <div className="downloads-shell downloads-hero-shell">
          <div className="downloads-hero-copy">
            <p className="downloads-eyebrow downloads-reveal-item">Downloads</p>
            <h1 id="downloads-title">
              <span className="downloads-hero-line">Get Bloom</span>
              <span className="downloads-hero-line">on your devices.</span>
            </h1>
            <p className="downloads-hero-lede downloads-reveal-item">One experience for focus, learning, exercise, reading, and everyday tasks — wherever you are.</p>
            <div className="downloads-hero-actions downloads-reveal-item">
              <Link className="button button-dark downloads-button" href="#launch-updates"><Bell aria-hidden="true" />Get launch notifications<ArrowRight aria-hidden="true" /></Link>
              <Link className="button downloads-button downloads-button-outline" href="/how-it-works">See how it works</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="downloads-platforms" id="platform-availability" aria-labelledby="downloads-platforms-title" data-downloads-reveal="">
        <div className="downloads-shell">
          <header className="downloads-section-heading downloads-reveal-item">
            <div>
              <p className="downloads-eyebrow">Availability</p>
              <h2 id="downloads-platforms-title">Platform availability</h2>
            </div>
            <p>Explore Bloom’s supported and planned platforms. We’ll update availability as each version is ready.</p>
          </header>
          <ul className="downloads-platform-grid" aria-label="Bloom release status by platform" data-downloads-reveal="">
            {platformOrder.map((platformId, index) => {
              const platform = platforms.find((item) => item.id === platformId);
              if (!platform) return null;
              const presentation = platformPresentation[platformId];
              return (
                <li className={`downloads-platform downloads-platform-${platformId}`} key={platformId} style={{ "--downloads-delay": `${index * 80}ms` } as CSSProperties}>
                  <div className="downloads-platform-mark"><PlatformIcon platformId={platformId} /></div>
                  <h3>{presentation.name}</h3>
                  <p className="downloads-platform-compatibility">{presentation.availability}</p>
                  <span className={`downloads-platform-status downloads-status-${platform.state}`}>{platform.label}</span>
                  {platform.downloadUrl ? (
                    <a className="downloads-platform-action" href={platform.downloadUrl} target="_blank" rel="noreferrer">
                      Download Bloom <ArrowUpRight aria-hidden="true" />
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {platformOrder.every((platformId) => !platforms.find((platform) => platform.id === platformId)?.downloadUrl) && (
            <div className="downloads-platform-updates">
              <p>We’ll notify you when Bloom is ready for your devices.</p>
              <TrackedLink className="downloads-platform-updates-link" href="/waitlist#join" event="homepage_cta_clicked" properties={{ destination: "waitlist", placement: "platform-availability" }}>
                Get launch notifications <ArrowRight aria-hidden="true" />
              </TrackedLink>
            </div>
          )}
        </div>
      </section>

      <section className="downloads-steps" aria-labelledby="downloads-steps-title" data-downloads-reveal="">
        <div className="downloads-shell downloads-steps-grid">
          <header className="downloads-steps-intro downloads-reveal-item">
            <h2 id="downloads-steps-title">How to get Bloom</h2>
            <p>A simple process, whichever platform you choose.</p>
          </header>
          <ol className="downloads-step-list">
            <li className="downloads-step downloads-reveal-item">
              <span className="downloads-step-number downloads-step-blue">1</span>
              <h3>Choose your device</h3>
              <p>Find your platform and check its current status above.</p>
              <ArrowRight className="downloads-step-arrow" aria-hidden="true" />
            </li>
            <li className="downloads-step downloads-reveal-item">
              <span className="downloads-step-number downloads-step-purple">2</span>
              <h3>Download Bloom</h3>
              <p>Use the verified store listing or installer when it’s available.</p>
              <ArrowRight className="downloads-step-arrow" aria-hidden="true" />
            </li>
            <li className="downloads-step downloads-reveal-item">
              <span className="downloads-step-number downloads-step-pink">3</span>
              <h3>Sign in &amp; get started</h3>
              <p>Create your account, then set up goals, routines, and focus preferences.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="downloads-launch" id="launch-updates" aria-labelledby="downloads-launch-title" data-downloads-reveal="">
        <Image
          className="downloads-launch-photo"
          src="/images/bloom-v3/mountain-sunrise-hd.webp"
          alt="Layered blue mountains beneath a peach sunrise, with sunlit rocks and flowers in the foreground."
          fill
          sizes="(max-width: 767px) 100vw, calc(100vw - 56px)"
        />
        <div className="downloads-launch-content">
          <p className="downloads-eyebrow">Bloom, wherever you are</p>
          <h2 id="downloads-launch-title">Be the first to know.</h2>
          <p>Get notified when Bloom launches, along with important updates and availability.</p>
          <div className="downloads-launch-form">
            <WaitlistForm variant="launch-banner" />
          </div>
        </div>
      </section>

      <section className="downloads-privacy" aria-labelledby="downloads-privacy-title" data-downloads-reveal="">
        <div className="downloads-shell downloads-privacy-grid">
          <div className="downloads-privacy-intro downloads-reveal-item">
            <p className="downloads-eyebrow">Privacy &amp; trust</p>
            <h2 id="downloads-privacy-title">Privacy details, made clear.</h2>
            <p>Family members keep separate accounts. Website analytics stay optional.</p>
          </div>
          <article className="downloads-trust downloads-reveal-item">
            <ShieldCheck aria-hidden="true" />
            <div><h3>Analytics are optional</h3><p>Website analytics stay off until you consent. <Link href="/cookies">Manage cookies</Link>.</p></div>
          </article>
          <article className="downloads-trust downloads-reveal-item">
            <Users aria-hidden="true" />
            <div><h3>Separate family accounts</h3><p>Family members keep their own accounts and wallets.</p></div>
          </article>
          <article className="downloads-trust downloads-reveal-item">
            <Trash2 aria-hidden="true" />
            <div><h3>Account deletion</h3><p><Link href="/delete-account">Submit a secure deletion request</Link>.</p></div>
          </article>
        </div>
      </section>

      <section className="downloads-faq" aria-labelledby="downloads-faq-title" data-downloads-reveal="">
        <div className="downloads-shell downloads-faq-grid">
          <header className="downloads-faq-intro downloads-reveal-item">
            <p className="downloads-eyebrow">FAQ</p>
            <h2 id="downloads-faq-title"><span>Frequently</span><span>Asked Questions</span></h2>
            <p>Quick answers about availability, installation, and more.</p>
          </header>
          <div className="downloads-faq-list downloads-reveal-item">
            <FAQList items={questions} indicator="chevron" />
          </div>
        </div>
      </section>
    </div>
  );
}
