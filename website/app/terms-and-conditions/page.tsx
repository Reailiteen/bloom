import type { Metadata } from "next";
import { LegalPageLinks } from "@/components/legal-page-links";
import { publishedCanonical } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms & Conditions draft",
  description: "Bloom’s working terms and conditions, awaiting confirmation of operator, pricing, and customer policies.",
  alternates: { canonical: publishedCanonical("/terms-and-conditions") },
  robots: { index: false, follow: false },
};

export default function TermsAndConditionsPage() {
  return <article className="legal-page page-width">
    <p className="eyebrow">Bloom · Terms</p>
    <div className="draft-banner"><b>Draft — not approved for publication.</b><span>Operator identity, launch jurisdictions, pricing, and customer policies remain unresolved. This page is not a final agreement.</span></div>
    <h1>Terms &amp;<br/><em>Conditions.</em></h1>
    <p className="page-lede">The working terms for using Bloom, including the areas that still need owner and legal review.</p>
    <LegalPageLinks current="terms" />
    <p className="legal-meta">Working draft · Prepared from repository review · 28 November 2026</p>
    <h2>Provider and applicability</h2><p>The party providing Bloom, its registered address, governing law, venue and launch markets are not yet confirmed. Those details must be completed and reviewed by counsel before customers can rely on these terms.</p>
    <h2>Bloom service</h2><p>Bloom is a digital wellbeing and productivity application covering exercise, study, reading, tasks and optional screen-time controls. Features and device permissions vary by operating system. Controls may not be active unless the user grants and maintains the required permissions. No website description guarantees that every device restriction is always enforced.</p>
    <h2>Paid product and beta access</h2><p>Bloom is a paid product. It does not offer a general public free tier or free trial. Public prices, billing schedules, plan inclusions, tax treatment and renewal terms have not been approved for publication. Selected beta participants may receive complimentary access only during testing, subject to invitation, TestFlight availability and applicable Apple requirements. Beta consideration does not guarantee selection or permanent free access.</p>
    <h2>Subscriptions and cancellation</h2><p>Where available, subscriptions are administered by the billing provider shown at purchase. Apple App Store and Google Play subscriptions generally must be managed through the relevant store. Bloom web billing cancellation and refund terms require owner approval. Deleting a Bloom account does not itself cancel a store subscription. Any active Bloom web billing agreement may need to be canceled before deletion can proceed.</p>
    <h2>Family accounts</h2><p>Family supervision is optional. Family members have separate accounts and balances. A family-linked or child account may require a guardian-reviewed deletion process to protect other family members. Bloom must not be used for covert monitoring or to access another person’s account.</p>
    <h2>Acceptable use and availability</h2><p>Use the app lawfully and only with authority to configure the device and accounts involved. Beta and unreleased features may change. No release dates are promised. Support availability, warranty terms, limitation of liability, dispute procedures and refund policy require legal review and must be added before launch.</p>
    <h2>Questions and deletion</h2><p>See the <a href="/delete-account">account deletion pathway</a> or <a href="/support">contact support</a>. The final terms must explain the operator, contact channel, effective date and customer rights for each launch market.</p>
    <h2>Unresolved before launch</h2><ul><li>Legal operator, address, launch markets, governing law and effective date.</li><li>Approved plan names, public prices, renewal and tax disclosures.</li><li>Refund eligibility, request channel and expected response handling for each billing provider.</li><li>Support commitments, liability, dispute and cancellation terms reviewed by counsel.</li></ul>
    <p className="draft-footer">This page is marked noindex and is not a final set of terms.</p>
  </article>;
}
