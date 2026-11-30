import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { WaitlistForm } from "@/components/waitlist-form";
import { IOSPageView } from "@/components/ios-page-view";
import { publishedCanonical } from "@/lib/site";

export const metadata: Metadata = {
  title: "iPhone launch updates",
  description: "Get notified when Bloom launches on iPhone. Beta consideration is a separate, optional opt-in.",
  alternates: { canonical: publishedCanonical("/ios") },
};

export default function IOSPage() {
  return (
    <div className="page-shell ios-page">
      <IOSPageView />
      <div className="page-width ios-launch-layout">
        <section className="ios-hero-copy">
          <p className="eyebrow">iPhone waitlist</p>
          <h1>Bloom for<br /><em>iPhone.</em></h1>
          <p className="page-lede">We’ll email you when Bloom is available for iPhone. You can also put your name forward for the beta.</p>
          <p className="availability-tag">Release date to be announced</p>
        </section>
        <section className="ios-launch-form" id="join" tabIndex={-1} aria-labelledby="ios-signup-title">
          <h2 id="ios-signup-title">Get launch updates</h2>
          <p>Join with your name and email address. No Bloom account required.</p>
          <WaitlistForm initialDevice="ios" />
        </section>
      </div>
      <section className="beta-explainer page-width">
        <h2>About the iPhone beta</h2>
        <div>
          <p>Beta consideration is optional. Selected testers may receive complimentary access through TestFlight during the testing period. Invitations depend on availability, and an invitation does not include a permanent subscription.</p>
          <Link className="text-link" href="/faq">Read the FAQ <ArrowRight aria-hidden="true" /></Link>
        </div>
      </section>
      <p className="ios-backlink page-width"><Link href="/download">See availability on other platforms</Link></p>
    </div>
  );
}
