import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PlatformList } from "@/components/platform-list";
import { platforms, publishedCanonical } from "@/lib/site";

export const metadata: Metadata = {
  title: "Download Bloom",
  description: "See Bloom’s verified release availability for Android, macOS, iPhone and Windows.",
  alternates: { canonical: publishedCanonical("/download") },
};

export default function DownloadPage() {
  const hasDownload = platforms.some((platform) => platform.downloadUrl);

  return (
    <div className="page-shell download-page">
      <section className="page-hero page-width download-masthead">
        <div>
          <p className="eyebrow">Availability</p>
          <h1>Bloom on<br /><em>your device.</em></h1>
        </div>
        <div>
          <p className="page-lede">{hasDownload ? "Find the verified public release for your device below." : "Public downloads are being prepared. Check the status of your device or join the waitlist for your devices."}</p>
          <Link className="text-link" href="/waitlist">Join the waitlist <ArrowUpRight aria-hidden="true" /></Link>
        </div>
      </section>
      <section className="page-width download-platforms" aria-label="Platform release status">
        <PlatformList />
      </section>
      <section className="release-details page-width">
        <div><h2>Release checks</h2></div>
        <div className="release-details-copy">
          <p>Each download will link to a verified store listing or installer. For macOS, that includes verifying the app’s signature and notarization before sharing the DMG. Direct installers will include version, operating system requirements, and integrity information.</p>
          <Link className="text-link" href="/support">Get help <ArrowUpRight aria-hidden="true" /></Link>
        </div>
      </section>
    </div>
  );
}
