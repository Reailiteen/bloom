import type { Metadata } from "next";
import { LegalPageLinks } from "@/components/legal-page-links";
import { publishedCanonical } from "@/lib/site";

export const metadata: Metadata = {
  title: "Labels & Markings",
  description: "Product and platform names, trademark notices, and attribution used by the Bloom website.",
  alternates: { canonical: publishedCanonical("/labels-and-markings") },
};

export default function LabelsAndMarkingsPage() {
  return <article className="legal-page page-width">
    <p className="eyebrow">Bloom · Product information</p>
    <h1>Labels &amp;<br/><em>Markings.</em></h1>
    <p className="page-lede">A guide to the names, platform references, and attribution used on this website.</p>
    <LegalPageLinks current="labels" />
    <section className="legal-info-card" aria-labelledby="bloom-markings-heading">
      <p className="legal-card-kicker">The product</p>
      <h2 id="bloom-markings-heading">Bloom</h2>
      <p>Bloom is the name used for this personal growth and screen-time management app and website. Product names, graphics, and other marks shown here identify Bloom. Their legal owner and registration details have not been supplied for publication.</p>
    </section>
    <section className="legal-info-card" aria-labelledby="platform-markings-heading">
      <p className="legal-card-kicker">Platform attribution</p>
      <h2 id="platform-markings-heading">Third-party names</h2>
      <p>Android is a trademark of Google LLC. The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the <a href="https://creativecommons.org/licenses/by/3.0/">Creative Commons Attribution 3.0 License</a>.</p>
      <p>Other third-party product and platform names are used to describe compatibility or availability. Those names and marks belong to their respective owners. Mention of a platform does not by itself indicate sponsorship or endorsement.</p>
    </section>
    <LegalPageLinks current="labels" />
  </article>;
}
