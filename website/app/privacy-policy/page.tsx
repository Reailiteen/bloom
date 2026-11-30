import type { Metadata } from "next";
import { LegalPageLinks } from "@/components/legal-page-links";
import { publishedCanonical } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy draft",
  description: "Bloom’s working privacy policy, based on current product behavior and awaiting owner and legal review.",
  alternates: { canonical: publishedCanonical("/privacy-policy") },
  robots: { index: false, follow: false },
};

export default function PrivacyPolicyPage() {
  return <article className="legal-page page-width">
    <p className="eyebrow">Bloom · Privacy</p>
    <div className="draft-banner"><b>Draft — not approved for publication.</b><span>Operator identity, launch markets, contact details, and retention practices still need confirmation. This page is not a final privacy policy.</span></div>
    <h1>Privacy<br/><em>Policy.</em></h1>
    <p className="page-lede">A clear account of the information Bloom handles and the choices available to you.</p>
    <LegalPageLinks current="privacy" />
    <p className="legal-meta">Working draft · Prepared from repository review · 28 November 2026</p>
    <h2>Who is responsible?</h2><p><strong>Unresolved commercial fact:</strong> the legal entity or individual responsible for Bloom, its registered address, launch markets, and a monitored privacy contact have not been provided. This draft cannot identify the data controller and must not be relied on as the final notice.</p>
    <h2>Does Bloom collect data?</h2><p><strong>Yes.</strong> When you create an account or use features that sync, Bloom sends data off your device and stores it beyond the request. This includes your email and account/profile identifiers; family links and profile settings; exercise, study, reading and task plans, records and progress; uploaded documents; credit and screen-time session records; and subscription or purchase-status information. Bloom uses Supabase for account, database, storage and server functions. This is collection under the definition used for App Store privacy disclosures.</p>
    <p>If you enable and use an AI feature, your prompt and related content are sent through Bloom’s server functions to the AI provider configured for that feature. The app also integrates with app-store and payment services, and RevenueCat where configured, to process or verify purchases and subscriptions. Those providers may receive the transaction and subscription information required for their services.</p>
    <p>When configured, Amplitude receives product events such as app opens, onboarding, activity, blocking and purchase events. Events can include a Bloom profile ID for non-child accounts. Sentry receives error diagnostics and may include a profile ID for signed-in non-child accounts. Amplitude events are suppressed for child profiles; Sentry omits a child profile ID, though diagnostic events may still be sent. Check production configuration to confirm which optional services are active.</p>
    <h2>Device permissions and blocking</h2><p>Bloom’s blocking services rely on operating-system permissions. Runtime checks are handled on-device. Selected app rules and family-managed website rules can be synced to Bloom so they can be applied across supported family devices. Configured macOS website addresses are intended to remain on-device. Final behavior varies by operating system and must be confirmed in release builds and privacy disclosures; do not interpret this as meaning all account data or all blocking settings stay local.</p>
    <h2>Children and families</h2><p>Bloom supports optional guardian and child accounts. Child profiles have separate accounts and balances. The product code disables third-party product analytics for child profiles. Applicable age rules, parental authorization, guardian access, the minimum age, and jurisdiction-specific disclosures require legal review before child account registration is offered publicly. The website waitlist is for adults and parents or legal guardians, not children.</p>
    <h2>Waitlist information</h2><p>When signup is available, Bloom stores the adult’s name, email address, and device choices for launch updates. Parent or guardian status and product interest are optional. Newsletter consent and iPhone beta consideration are separate choices. The form does not ask for children’s details. The operator, hosting region, retention period, deletion contact and processors still need to be confirmed for this notice.</p>
    <h2>Requests, exports and deletion</h2><p>Bloom app code includes account export and a personal account deletion process. A deletion request requires a recent sign-in. Family-linked requests require review; active Bloom web billing can prevent immediate deletion. Personal account deletion removes eligible app records and private uploads. Billing or security records may need lawful retention, but the final categories and periods have not been approved. A website deletion route is available at <a href="/delete-account">Delete an account</a>.</p>
    <h2>International transfers, security and retention</h2><p>Bloom uses third-party processors. Data locations, safeguards for international transfers, retention schedules, backup handling and incident contacts remain to be confirmed by the business owner. Do not treat this draft as a complete account of those controls.</p>
    <h2>Your choices and rights</h2><p>Rights depend on where you live and may include access, correction, deletion, objection, restriction and complaint. To contact Bloom, use <a href="/contact">the contact form</a> once its support routing is configured. Launch-region and legal review are required to provide the correct process and response timelines.</p>
    <h2>Cookies and analytics</h2><p>The site uses local storage to remember whether optional analytics are allowed or kept off. Optional Amplitude requests remain disabled unless a public analytics key is configured and you have accepted. No advertising cookie is intentionally used. The final hosting, log, analytics and consent setup must be checked before publication.</p>
    <h2>Unresolved before launch</h2><ul><li>Controller name, registered address, public domain and monitored privacy contact.</li><li>Launch countries and legal applicability including Qatar PDPPL, GDPR and children’s privacy requirements.</li><li>Provider contracts, processing locations, transfer safeguards and AI provider identity.</li><li>Retention periods, backup deletion schedule, billing record exceptions and security incident process.</li><li>Production analytics settings, app store disclosures and children’s consent flow.</li></ul>
    <p className="draft-footer">This page is marked noindex and is not a final privacy policy.</p>
  </article>;
}
