import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { WaitlistForm } from "@/components/waitlist-form";

export function SiteFooter({ variant = "standard" }: { variant?: "standard" | "features" | "waitlist" }) {
  if (variant === "waitlist") {
    return (
      <footer className="site-footer site-footer-waitlist">
        <Image className="waitlist-footer-wave" src="/images/bloom/waitlist/footer-wave.svg" alt="" aria-hidden="true" width={1200} height={190} unoptimized />
        <div className="waitlist-footer-main">
          <div className="waitlist-footer-brand">
            <Wordmark inverse />
            <p>Turn your time into<br />real progress.</p>
          </div>
          <nav className="waitlist-footer-column" aria-label="Product links">
            <h2>Product</h2>
            <Link href="/how-it-works">How It Works</Link>
            <Link href="/features">Features</Link>
            <Link href="/downloads">Downloads</Link>
          </nav>
          <nav className="waitlist-footer-column" aria-label="Company links">
            <h2>Company</h2>
            <Link href="/contact">Contact</Link>
          </nav>
          <nav className="waitlist-footer-column waitlist-footer-resources" aria-label="Resources">
            <h2>Resources</h2>
            <Link href="/faq">FAQ</Link>
            <Link href="/support">Support</Link>
            <Link href="/labels-and-markings">Labels &amp; Markings</Link>
            <Link href="/privacy-policy">Privacy Policy <span className="draft-label">draft</span></Link>
            <Link href="/terms-and-conditions">Terms &amp; Conditions <span className="draft-label">draft</span></Link>
          </nav>
          <div className="waitlist-footer-divider" aria-hidden="true" />
        </div>
        <div className="waitlist-footer-bottom">
          <span>© {new Date().getFullYear()} Bloom. All rights reserved.</span>
          <Link href="/waitlist#join">Join the launch list <ArrowRight aria-hidden="true" /></Link>
        </div>
      </footer>
    );
  }

  if (variant === "features") {
    return (
      <footer className="site-footer site-footer-features">
        <div className="footer-main">
          <div className="footer-brand">
            <Wordmark inverse />
            <p>Focus. Progress. Balance.</p>
          </div>
          <div className="footer-column">
            <h2>Product</h2>
            <Link href="/features">Features</Link>
            <Link href="/how-it-works">How It Works</Link>
            <Link href="/downloads">Downloads</Link>
          </div>
          <div className="footer-column">
            <h2>Support</h2>
            <Link href="/faq">FAQ</Link>
            <Link href="/support">Help Center</Link>
            <Link href="/contact">Contact</Link>
          </div>
          <div className="footer-column">
            <h2>Company</h2>
            <Link href="/labels-and-markings">Labels &amp; Markings</Link>
            <Link href="/privacy-policy">Privacy Policy <span className="draft-label">draft</span></Link>
            <Link href="/terms-and-conditions">Terms &amp; Conditions <span className="draft-label">draft</span></Link>
            <Link href="/delete-account">Account deletion</Link>
          </div>
          <section className="features-footer-newsletter" aria-labelledby="features-footer-newsletter-title">
            <h2 id="features-footer-newsletter-title">Stay in the loop.</h2>
            <p>Choose a device for launch updates. Newsletter email is optional.</p>
            <WaitlistForm variant="features-footer" />
          </section>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Bloom. All rights reserved.</span>
          <p>Read our <Link href="/privacy-policy">Privacy Policy draft</Link> and <Link href="/cookies">cookie choices</Link>.</p>
        </div>
      </footer>
    );
  }

  return (
    <footer className="site-footer">
      <Image className="footer-wave" src="/images/bloom-v3/footer-wave.svg" alt="" aria-hidden="true" width={1200} height={190} unoptimized />
      <div className="footer-main">
        <div className="footer-brand">
          <Wordmark inverse />
          <p className="footer-default-tagline">Focus. Progress. Balance.</p>
          <p className="footer-hiw-tagline">Turn your time into real progress.</p>
        </div>
        <div className="footer-column">
          <h2>Explore</h2>
          <Link href="/features">Features</Link>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/#families">For families</Link>
          <Link href="/downloads">Downloads</Link>
        </div>
        <div className="footer-column">
          <h2>Help</h2>
          <Link href="/faq">Frequently asked questions</Link>
          <Link href="/support">Support</Link>
          <Link href="/contact">Contact Bloom</Link>
          <Link href="/delete-account">Delete an account</Link>
        </div>
        <div className="footer-column">
          <h2>Information</h2>
          <Link href="/labels-and-markings">Labels &amp; Markings</Link>
          <Link href="/privacy-policy">Privacy Policy <span className="draft-label">draft</span></Link>
          <Link href="/terms-and-conditions">Terms &amp; Conditions <span className="draft-label">draft</span></Link>
          <Link href="/cookies">Cookies</Link>
          <Link href="/waitlist#join">Launch updates</Link>
        </div>
        <Link className="button footer-hiw-download" href="/downloads#launch-updates">Get Bloom <ArrowRight aria-hidden="true" /></Link>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Bloom</span>
        <p>Android is a trademark of Google LLC. The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the <a href="https://creativecommons.org/licenses/by/3.0/">Creative Commons 3.0 Attribution License</a>.</p>
      </div>
    </footer>
  );
}
