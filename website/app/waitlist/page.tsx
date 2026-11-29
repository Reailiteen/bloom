import type { Metadata } from "next";
import Link from "next/link";
import { WaitlistForm } from "@/components/waitlist-form";
import { publishedCanonical } from "@/lib/site";
import { deviceOptions } from "@/lib/waitlist-preferences";

export const metadata: Metadata = {
  title: "Join the Bloom waitlist",
  description: "Choose your devices and get an email when Bloom launches for them.",
  alternates: { canonical: publishedCanonical("/waitlist") },
};

export default async function WaitlistPage({ searchParams }: { searchParams: Promise<{ device?: string | string[] }> }) {
  const { device } = await searchParams;
  const initialDevice = deviceOptions.find(option => option.id === device)?.id;

  return (
    <div className="page-shell">
      <div className="page-width ios-launch-layout">
        <section className="ios-hero-copy">
          <h1>Join the Bloom <em>waitlist.</em></h1>
          <p className="page-lede">Choose the devices you use. We’ll email you when Bloom launches for them.</p>
          <Link className="text-link" href="/download">Check platform availability</Link>
        </section>
        <section className="ios-launch-form" id="join" tabIndex={-1} aria-labelledby="waitlist-title">
          <h2 id="waitlist-title">Get launch updates</h2>
          <WaitlistForm initialDevice={initialDevice} />
        </section>
      </div>
    </div>
  );
}
